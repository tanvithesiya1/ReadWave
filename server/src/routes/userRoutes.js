const express = require('express');
const upload = require('../middleware/uploadMiddleware');
const { protect, adminOnly } = require('../middleware/authMiddleware');
const {
  getMe,
  updateMe,
  deleteMe,
  getUsers,
  getPublicUser,
  getPublicUserByName,
  lookupUsers,
  getRecentActivity,
  getCreatorStats,
  toggleFollowUser,
  claimDailyLoginReward,
  deleteUser
} = require('../controllers/userController');

const router = express.Router();

router.get('/me', protect, getMe);
router.put('/me', protect, upload.single('photo'), updateMe);
router.delete('/me', protect, deleteMe);
router.get('/public/by-name/:name', protect, getPublicUserByName);
router.get('/public/:id', protect, getPublicUser);
router.get('/lookup', protect, lookupUsers);
router.get('/activity', protect, getRecentActivity);
router.get('/creator-stats', protect, getCreatorStats);
router.post('/daily-login', protect, claimDailyLoginReward);
router.post('/follow/:id', protect, toggleFollowUser);
router.get('/', protect, adminOnly, getUsers);
router.delete('/:id', protect, adminOnly, deleteUser);

module.exports = router;
