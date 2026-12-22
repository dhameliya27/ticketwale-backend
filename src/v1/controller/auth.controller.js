const authService = require("../services/auth.services");
const errorMessage = require("../../../common/errorMessage");
const { cookieName, cookieOptions } = require("../middleware/session");
const previousCookieOptions = { ...cookieOptions, path: "/api/v1/auth" };

function clearAdminCookie(res) {
  res.clearCookie(cookieName, cookieOptions);
  res.clearCookie(cookieName, previousCookieOptions);
}

exports.login = async (req, res) => {
  try {
    const result = await authService.login(
      req.body,
      req.cookies[cookieName],
      req.superAdminIds,
    );
    if (!result) {
      return res
        .status(errorMessage.DATABASE[0])
        .json({ message: errorMessage.DATABASE[1] });
    }
    if (result.success === false) {
      return res
        .status(result.status)
        .json({
          message: result.message,
          ...(result.code && { code: result.code }),
        });
    }
    const { session, ...body } = result;
    exports.writeAdminCookie(res, session);
    return res.status(body.status).json(body);
  } catch {
    return res
      .status(errorMessage.DATABASE[0])
      .json({ message: errorMessage.DATABASE[1] });
  }
};

exports.getCurrentUser = async (req, res) => {
  try {
    const result = await authService.getCurrentUser(
      req.cookies[cookieName],
      req.superAdminIds,
    );
    if (!result) {
      return res
        .status(errorMessage.DATABASE[0])
        .json({ message: errorMessage.DATABASE[1] });
    }
    if (result.success === false) {
      if (result.status === errorMessage.UNAUTHORIZED[0]) {
        clearAdminCookie(res);
      }
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(result.status).json(result);
  } catch {
    return res
      .status(errorMessage.DATABASE[0])
      .json({ message: errorMessage.DATABASE[1] });
  }
};

exports.logout = async (req, res) => {
  try {
    const result = await authService.logout(req.cookies[cookieName]);
    if (!result) {
      return res
        .status(errorMessage.DATABASE[0])
        .json({ message: errorMessage.DATABASE[1] });
    }
    if (result.success) {
      clearAdminCookie(res);
    }
    if (result.success === false) {
      if (result.status === errorMessage.UNAUTHORIZED[0]) {
        clearAdminCookie(res);
      }
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(result.status).json(result);
  } catch {
    return res
      .status(errorMessage.DATABASE[0])
      .json({ message: errorMessage.DATABASE[1] });
  }
};

exports.listOrganizations = async (req, res) => {
  try {
    const result = await authService.listOrganizations(
      req.organizationQuery,
      req.cookies[cookieName],
      req.superAdminIds,
    );
    if (!result) {
      return res
        .status(errorMessage.DATABASE[0])
        .json({ message: errorMessage.DATABASE[1] });
    }
    if (result.success === false) {
      if (result.status === errorMessage.UNAUTHORIZED[0]) {
        clearAdminCookie(res);
      }
      return res.status(result.status).json({ message: result.message });
    }
    return res.status(result.status).json(result);
  } catch {
    return res
      .status(errorMessage.DATABASE[0])
      .json({ message: errorMessage.DATABASE[1] });
  }
};

exports.writeAdminCookie = (res, session) => {
  res.cookie(cookieName, session.token, {
    ...cookieOptions,
    ...(session.maxAge !== undefined && { maxAge: session.maxAge }),
  });
  res.clearCookie(cookieName, previousCookieOptions);
};
