const bcrypt = require('bcryptjs');
const User = require('../models/User');
const generateToken = require('../utils/generateToken');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { isReadwaveEmail, normalizeEmail } = require('../utils/emailValidation');

const serializeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  photo: user.photo,
  role: user.role,
  coins: user.coins || 0,
  followers: user.followers || [],
  following: user.following || [],
  followersCount: user.followers?.length || 0,
  followingCount: user.following?.length || 0,
  unlockedChapters: user.unlockedChapters || [],
  lastDailyRewardAt: user.lastDailyRewardAt || null
});

const register = asyncHandler(async (req, res, next) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return next(new AppError('Name, email and password are required', 400));
  }

  const normalizedEmail = normalizeEmail(email);
  if (!isReadwaveEmail(normalizedEmail)) {
    return next(new AppError('Email must end with @readwave.com', 400));
  }

  const existingUser = await User.findOne({ email: normalizedEmail });
  if (existingUser) {
    return next(new AppError('Email already exists', 409));
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email: normalizedEmail,
    password: hashedPassword,
    photo: req.file ? `/uploads/${req.file.filename}` : ''
  });

  const token = generateToken(user._id);

  res.cookie('readwave_token', token, {
    httpOnly: true,
    secure: false,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  res.status(201).json({
    success: true,
    token,
    user: serializeUser(user)
  });
});

const login = asyncHandler(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError('Email and password are required', 400));
  }

  const user = await User.findOne({ email: normalizeEmail(email) }).select('+password');
  if (!user) {
    return next(new AppError('Invalid credentials', 401));
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    return next(new AppError('Invalid credentials', 401));
  }

  const token = generateToken(user._id);

  res.cookie('readwave_token', token, {
    httpOnly: true,
    secure: false,
    maxAge: 7 * 24 * 60 * 60 * 1000
  });

  res.json({
    success: true,
    token,
    user: serializeUser(user)
  });
});

const logout = asyncHandler(async (_req, res) => {
  res.clearCookie('readwave_token');
  res.json({ success: true, message: 'Logged out' });
});

module.exports = { register, login, logout };
