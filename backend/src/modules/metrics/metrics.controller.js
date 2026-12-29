const metricsService = require('./metrics.service');

async function getSummary(req, res, next) {
  try {
    const summary = await metricsService.getSummary();
    return res.status(200).json(summary);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSummary,
};
