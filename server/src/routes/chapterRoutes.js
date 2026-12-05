const express = require('express');
const { protect, optionalProtect } = require('../middleware/authMiddleware');
const { getChapterContent, unlockChapter } = require('../controllers/chapterController');

const router = express.Router();

router.get('/:chapterId/content', optionalProtect, getChapterContent);
router.post('/unlock/:chapterId', protect, unlockChapter);

module.exports = router;
