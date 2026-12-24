import mongoose from 'mongoose';

export const REPORT_LIMIT = 3;
export const REASONS = ['copyright', 'inappropriate', 'spam'];

// Report handler: one report per user. At REPORT_LIMIT open reports the post goes back to admin approval.
export const reportPost = (Model, filter = {}) => async (req, res) => {
  try {
    const reason = String(req.body?.reason || '');
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid post.' });
    if (!REASONS.includes(reason)) return res.status(400).json({ message: 'Invalid report reason.' });
    const live = { ...filter, _id: id, status: 'approved' };
    const post = await Model.findOne(live).select('creator').lean();
    if (!post) return res.status(404).json({ message: 'Post not found.' });
    if (String(post.creator) === String(req.user._id)) return res.status(400).json({ message: 'You cannot report your own post.' });
    await Model.updateOne(
      { ...live, 'reports.user': { $ne: req.user._id } },
      { $push: { reports: { user: req.user._id, reason } }, $inc: { openReports: 1 } }
    );
    await Model.updateOne({ ...live, openReports: { $gte: REPORT_LIMIT } }, { $set: { status: 'pending' } });
    res.json({ message: 'Report submitted for review.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
