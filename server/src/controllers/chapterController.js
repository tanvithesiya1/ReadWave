const asyncHandler = require('../utils/asyncHandler');
const {
  getChapterContentForUser,
  unlockPaidChapterForUser
} = require('../services/chapterAccessService');

const getChapterContent = asyncHandler(async (req, res) => {
  const result = await getChapterContentForUser({
    chapterId: req.params.chapterId,
    userId: req.user?._id || null
  });

  res.status(result.locked ? 403 : 200).json(result);
});

const unlockChapter = asyncHandler(async (req, res) => {
  const result = await unlockPaidChapterForUser({
    chapterId: req.params.chapterId,
    userId: req.user._id
  });

  res.json({
    success: true,
    data: result
  });
});

module.exports = {
  getChapterContent,
  unlockChapter
};
