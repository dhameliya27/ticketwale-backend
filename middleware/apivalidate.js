const { decrypt } = require("../common/commonFunction");
const User = require("../model/user.model");

exports.apiAuth = async function (req, res, next) {
  let requestId = req.headers?.["x-request-id"];
  if (!requestId) {
    return res.status(400).json({
      success: false,
      message: "Missing header"
    });
  } else {
    requestId = await decrypt(requestId)
  }
  try {
    const findHashId = await User.findOne({
      tokens: { $elemMatch: { hashId: requestId } }
    }).lean();
    if(!findHashId) {
      return res.status(401).json({ message: 'Unauthorized' });
    } else {
      next()
    }
  } catch (err) {
    console.log(err);
    res.status(500).json({ error: 'Internal server error' });
  }
};
