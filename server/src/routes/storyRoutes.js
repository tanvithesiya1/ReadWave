const express = require('express');
const uploadImage = require('../middleware/uploadMiddleware');
const uploadAudio = require('../middleware/uploadAudioMiddleware');
const { protect, optionalProtect } = require('../middleware/authMiddleware');
const {
  createStory,
  getStories,
  getStoryById,
  updateStory,
  deleteStory,
  toggleLike,
  toggleBookmark,
  getChapterMarks,
  toggleChapterMark,
  rateStory,
  updateReadingProgress,
  uploadAudioFile,
  getRecommendations
} = require('../controllers/storyController');

const router = express.Router();

router.get('/', optionalProtect, getStories);
router.post('/upload-audio', protect, uploadAudio.single('audio'), uploadAudioFile);
router.post('/progress', protect, updateReadingProgress);
router.get('/recommendations', protect, getRecommendations);
router.get('/:id', optionalProtect, getStoryById);
router.post('/', protect, uploadImage.single('coverImage'), createStory);
router.put('/:id', protect, uploadImage.single('coverImage'), updateStory);
router.delete('/:id', protect, deleteStory);
router.patch('/:id/like', protect, toggleLike);
router.patch('/:id/bookmark', protect, toggleBookmark);
router.get('/:id/chapters/:chapter/marks', protect, getChapterMarks);
router.patch('/:id/chapters/:chapter/marks', protect, toggleChapterMark);
router.post('/:id/rate', protect, rateStory);

module.exports = router;
