const Comment = require('../models/Comment');
const Story = require('../models/Story');

const serializeComment = (comment, viewerId, storyAuthorId) => {
  const userId = comment.user?._id?.toString?.() || '';

  return {
    _id: comment._id.toString(),
    content: comment.content,
    createdAt: comment.createdAt,
    parentComment: comment.parentComment?.toString?.() || null,
    likeCount: Array.isArray(comment.likes) ? comment.likes.length : 0,
    likedByViewer: !!viewerId && (comment.likes || []).some((entry) => entry?.toString?.() === viewerId),
    isAuthorComment: !!storyAuthorId && storyAuthorId === userId,
    replies: [],
    user: {
      _id: userId,
      name: comment.user?.name || 'Reader',
      photo: comment.user?.photo || ''
    }
  };
};

const buildCommentTree = (comments, viewerId, storyAuthorId) => {
  const byId = new Map();
  const roots = [];

  comments.forEach((comment) => {
    byId.set(comment._id.toString(), serializeComment(comment, viewerId, storyAuthorId));
  });

  comments.forEach((comment) => {
    const serialized = byId.get(comment._id.toString());
    const parentId = comment.parentComment?.toString?.();
    if (parentId && byId.has(parentId)) {
      byId.get(parentId).replies.push(serialized);
    } else {
      roots.push(serialized);
    }
  });

  const sortReplies = (items) => {
    items.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    items.forEach((item) => sortReplies(item.replies));
  };

  sortReplies(roots);
  roots.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return roots;
};

const addComment = async (req, res) => {
  try {
    const { story, content, parentComment } = req.body;

    if (!story || !content) {
      return res.status(400).json({ message: 'Story and content are required' });
    }

    const existingStory = await Story.findById(story).select('createdBy');
    if (!existingStory) {
      return res.status(404).json({ message: 'Story not found' });
    }

    if (parentComment) {
      const parent = await Comment.findById(parentComment).select('story');
      if (!parent || parent.story?.toString?.() !== story) {
        return res.status(400).json({ message: 'Reply target is invalid' });
      }
    }

    const comment = await Comment.create({
      story,
      content,
      user: req.user._id,
      parentComment: parentComment || null,
      storyAuthor: existingStory.createdBy
    });

    await comment.populate('user', 'name photo');
    return res.status(201).json(
      serializeComment(comment, req.user?._id?.toString?.() || '', existingStory.createdBy?.toString?.() || '')
    );
  } catch (error) {
    return res.status(400).json({ message: 'Failed to add comment', error: error.message });
  }
};

const toggleCommentLike = async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.commentId).populate('user', 'name photo');
    if (!comment) {
      return res.status(404).json({ message: 'Comment not found' });
    }

    const viewerId = req.user._id.toString();
    const likeIndex = (comment.likes || []).findIndex((entry) => entry?.toString?.() === viewerId);
    if (likeIndex >= 0) {
      comment.likes.splice(likeIndex, 1);
    } else {
      comment.likes.push(req.user._id);
    }

    await comment.save();
    const story = await Story.findById(comment.story).select('createdBy');
    return res.json(serializeComment(comment, viewerId, story?.createdBy?.toString?.() || ''));
  } catch (error) {
    return res.status(400).json({ message: 'Failed to update comment like', error: error.message });
  }
};

const getCommentsByStory = async (req, res) => {
  const viewerId = req.user?._id?.toString?.() || '';
  const story = await Story.findById(req.params.storyId).select('createdBy');
  const comments = await Comment.find({ story: req.params.storyId }).populate('user', 'name photo').sort({ createdAt: 1 });

  return res.json(buildCommentTree(comments, viewerId, story?.createdBy?.toString?.() || ''));
};

module.exports = { addComment, getCommentsByStory, toggleCommentLike };
