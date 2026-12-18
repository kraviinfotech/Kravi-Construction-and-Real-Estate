import 'dotenv/config';
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { app } from '../src/app.js';
import User from '../src/modules/user/user.model.js';
import Company from '../src/modules/company/company.model.js';
import { ConstructionModels } from '../src/modules/construction/construction.models.js';
import { RealEstateModels } from '../src/modules/real-estate/real-estate.models.js';
import { FinanceModels } from '../src/modules/finance/finance.models.js';
import { gstBreakup } from '../src/shared/money.js';
import Project from '../src/modules/project/project.model.js';
import { authorizeProject } from '../src/shared/tenant.js';

let mongo;
before(async () => {
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-at-least-32-characters';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-at-least-32-characters';
  const testUri = process.env.MONGODB_TEST_URI;
  if (testUri) {
    await mongoose.connect(testUri);
  } else {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
  }
});
after(async () => {
  await mongoose.disconnect();
  if (mongo) await mongo.stop();
});

test('registers a company and owner', async () => {
  const response = await request(app).post('/api/v1/companies/register').send({
    companyName: 'ABC Builders', companyCode: 'ABC001', businessType: 'Construction',
    email: 'office@abc.test', mobile: '9999999999', address: 'Main Road', state: 'Gujarat',
    city: 'Surat', pincode: '395001', country: 'India', ownerName: 'A Owner',
    ownerEmail: 'owner@abc.test', ownerPassword: 'StrongPass1',
  });
  assert.equal(response.status, 201);
  assert.equal(response.body.data.company.code, 'ABC001');
  const loginResponse = await request(app).post('/api/v1/auth/login').send({
    email: 'OWNER@ABC.TEST', password: 'StrongPass1',
  });
  assert.equal(loginResponse.status, 200);
  assert.equal(loginResponse.body.data.user.email, 'owner@abc.test');
});

test('rejects invalid credentials', async () => {
  await User.create({ name: 'Test', email: 'login.test@example.com', passwordHash: await bcrypt.hash('StrongPass1', 12) });
  const response = await request(app).post('/api/v1/auth/login').send({ email: 'login.test@example.com', password: 'WrongPass1' });
  assert.equal(response.status, 401);
});

test('rejects protected APIs without a token', async () => {
  const response = await request(app).get('/api/v1/projects');
  assert.equal(response.status, 401);
});

test('rejects duplicate company codes', async () => {
  await Company.create({ name: 'Existing', code: 'DUP001', businessType: 'Builder', email: 'x@test.com', mobile: '1234567890', address: 'Address', state: 'State', city: 'City', pincode: '123456' });
  const response = await request(app).post('/api/v1/companies/register').send({
    companyName: 'Duplicate', companyCode: 'DUP001', businessType: 'Construction',
    email: 'office@dup.test', mobile: '9999999999', address: 'Main Road', state: 'Gujarat',
    city: 'Surat', pincode: '395001', ownerName: 'Owner', ownerEmail: 'new-owner@dup.test', ownerPassword: 'StrongPass1',
  });
  assert.equal(response.status, 409);
});

test('persists a daily site report with draft status', async () => {
  const company = await Company.findOne();
  const project = await mongoose.model('Project').create({ companyId: company._id, name: 'Test Project', code: 'TEST-P1', projectType: 'Residential' });
  const site = await ConstructionModels.Site.create({ companyId: company._id, projectId: project._id, name: 'Test Site', code: 'SITE-1' });
  const user = await User.create({ name: 'Reporter', email: 'reporter@test.example', passwordHash: await bcrypt.hash('StrongPass1', 12) });
  const report = await ConstructionModels.DSR.create({ companyId: company._id, projectId: project._id, siteId: site._id, reportingDate: new Date(), preparedBy: user._id, workCompleted: 'Foundation work', labourCount: 20 });
  assert.equal(report.status, 'Draft');
  assert.equal(report.labourCount, 20);
});

test('enforces unit uniqueness within project hierarchy', async () => {
  const company = await Company.findOne();
  const project = await mongoose.model('Project').create({ companyId: company._id, name: 'Estate Project', code: 'EST-P1', projectType: 'Residential' });
  const building = await RealEstateModels.Building.create({ companyId: company._id, projectId: project._id, name: 'A', code: 'A' });
  const wing = await RealEstateModels.Wing.create({ companyId: company._id, projectId: project._id, buildingId: building._id, name: 'North', code: 'N' });
  const floor = await RealEstateModels.Floor.create({ companyId: company._id, projectId: project._id, buildingId: building._id, wingId: wing._id, name: 'First', number: 1 });
  await RealEstateModels.Unit.create({ companyId: company._id, projectId: project._id, buildingId: building._id, wingId: wing._id, floorId: floor._id, unitNumber: '101', propertyType: 'Flat' });
  await assert.rejects(() => RealEstateModels.Unit.create({ companyId: company._id, projectId: project._id, buildingId: building._id, wingId: wing._id, floorId: floor._id, unitNumber: '101', propertyType: 'Flat' }));
});

test('creates balanced journal and CGST/SGST tax breakup', async () => {
  const company = await Company.findOne();
  const asset = await FinanceModels.Account.create({ companyId: company._id, code: 'CA-TEST', name: 'Test Cash', category: 'Assets', openingBalance: '1000' });
  const income = await FinanceModels.Account.create({ companyId: company._id, code: 'IN-TEST', name: 'Test Income', category: 'Income' });
  const journal = await FinanceModels.JournalEntry.create({
    companyId: company._id, entryNumber: 'JE-TEST-1', entryDate: new Date(), narration: 'Test',
    idempotencyKey: 'je-test-1', status: 'Draft',
    lines: [{ accountId: asset._id, debit: '118', credit: '0' }, { accountId: income._id, debit: '0', credit: '118' }],
  });
  const debit = journal.lines.reduce((sum, line) => sum + Number(line.debit.toString()), 0);
  const credit = journal.lines.reduce((sum, line) => sum + Number(line.credit.toString()), 0);
  assert.equal(debit, credit);
  assert.deepEqual(gstBreakup(1000, 18, 'Gujarat', 'Gujarat'), { taxableValue: 1000, cgst: 90, sgst: 90, igst: 0, taxTotal: 180 });
});

test('rejects project authorization across companies', async () => {
  const companyA = await Company.findOne();
  const companyB = await Company.create({
    name: 'Other Tenant', code: 'OTHER001', businessType: 'Builder', email: 'other@test.com',
    mobile: '9999999998', address: 'Other Road', state: 'Gujarat', city: 'Ahmedabad', pincode: '380001',
  });
  const projectB = await Project.create({ companyId: companyB._id, name: 'Other Project', code: 'OTHER-P1', projectType: 'Commercial' });
  await assert.rejects(
    () => authorizeProject({ companyId: companyA._id.toString(), user: { id: new mongoose.Types.ObjectId().toString(), platformRole: 'User' } }, projectB._id),
    (error) => error.statusCode === 403,
  );
});

test('journal reversal is posted and original is reversed', async () => {
  const company = await Company.findOne();
  const original = await FinanceModels.JournalEntry.create({
    companyId: company._id, entryNumber: 'JE-REV-TEST', entryDate: new Date(), status: 'Posted',
    idempotencyKey: 'je-rev-test', lines: [
      { accountId: (await FinanceModels.Account.findOne({ companyId: company._id, code: 'CA-TEST' }))._id, debit: '50', credit: '0' },
      { accountId: (await FinanceModels.Account.findOne({ companyId: company._id, code: 'IN-TEST' }))._id, debit: '0', credit: '50' },
    ],
  });
  const reversal = await FinanceModels.JournalEntry.create({
    companyId: company._id, entryNumber: 'JE-REV-TEST-REV',
    entryDate: new Date(), status: 'Posted', reversalOfId: original._id, isReversal: true,
    idempotencyKey: `reverse-${original._id}`, lines: [
      { accountId: original.lines[0].accountId, debit: '0', credit: '50' },
      { accountId: original.lines[1].accountId, debit: '50', credit: '0' },
    ],
  });
  original.status = 'Reversed';
  await original.save();
  const posted = await FinanceModels.JournalEntry.find({ companyId: company._id, status: 'Posted' });
  assert.ok(posted.some((entry) => entry._id.toString() === reversal._id.toString()));
  assert.equal((await FinanceModels.JournalEntry.findById(original._id)).status, 'Reversed');
});

test('trial balance debits and credits remain equal', async () => {
  const company = await Company.findOne();
  const entries = await FinanceModels.JournalEntry.find({ companyId: company._id, status: 'Posted' });
  let debits = 0;
  let credits = 0;
  for (const entry of entries) for (const line of entry.lines) {
    debits += Number(line.debit.toString());
    credits += Number(line.credit.toString());
  }
  assert.equal(debits, credits);
});
