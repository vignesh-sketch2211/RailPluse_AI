const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DEPARTMENTS = ['Medical', 'Security', 'Electrical', 'Cleanliness', 'Catering'];
const ROLES = ['passenger', 'staff', 'admin'];
const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam'];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      default: 'passenger',
      index: true,
    },
    department: {
      type: String,
      enum: [...DEPARTMENTS, null],
      default: null,
      validate: {
        validator(val) {
          if (this.role === 'staff') {
            return DEPARTMENTS.includes(val);
          }
          return true;
        },
        message: 'Staff members must belong to a valid department (Medical, Security, Electrical, Cleanliness, Catering).',
      },
    },
    assignedStationCode: {
      type: String,
      uppercase: true,
      trim: true,
      default: null,
      validate: {
        validator(val) {
          if (this.role === 'staff') {
            return typeof val === 'string' && val.trim().length >= 2;
          }
          return true;
        },
        message: 'Staff members must have an assignedStationCode (e.g., SA, CBE, NDLS).',
      },
    },
    preferredLanguage: {
      type: String,
      enum: LANGUAGES,
      default: 'English',
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index({ department: 1, assignedStationCode: 1 });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
  return next();
});

userSchema.methods.comparePassword = function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
module.exports.DEPARTMENTS = DEPARTMENTS;
module.exports.ROLES = ROLES;
module.exports.LANGUAGES = LANGUAGES;
