const express = require('express');
const { protect, optionalProtect } = require('../middleware/authMiddleware');
const { addComment, getCommentsByStory, toggleCommentLike } = require('../controllers/commentController');

const router = express.Router();

router.post('/', protect, addComment);
router.patch('/:commentId/like', protect, toggleCommentLike);
router.get('/:storyId', optionalProtect, getCommentsByStory);

module.exports = router;
