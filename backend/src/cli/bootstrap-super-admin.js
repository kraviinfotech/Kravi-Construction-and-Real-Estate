import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../modules/user/user.model.js';

if (!process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL || !process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD) {
  console.error('Set BOOTSTRAP_SUPER_ADMIN_EMAIL and BOOTSTRAP_SUPER_ADMIN_PASSWORD');
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI);
const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
let user = await User.findOne({ email }).select('+passwordHash +platformRole');
if (!user) {
  user = await User.create({ name: 'Super Admin', email, passwordHash: await bcrypt.hash(process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD, 12), status: 'Active', platformRole: 'Super Admin' });
} else {
  user.passwordHash = await bcrypt.hash(process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD, 12);
  user.platformRole = 'Super Admin';
  await user.save();
}
console.log(`Super Admin provisioned: ${email}`);
await mongoose.disconnect();
