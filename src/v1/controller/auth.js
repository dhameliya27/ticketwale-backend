const authService = require("../services/auth.services");
const errorMessage = require("../../../common/errorMessage");
const { cookieName, cookieOptions } = require("../middleware/session");

const previousCookieOptions = { ...cookieOptions, path: "/api/v1/auth" };

function storageFailure(res) {
  return res
    .status(errorMessage.DATABASE[0])
    .json({ message: errorMessage.DATABASE[1] });
}

function handleResponse(res, result) {
  if (!result) {
    return storageFailure(res);
  }

  if (result.success === false) {
    if (result.status === errorMessage.UNAUTHORIZED[0]) {
      res.clearCookie(cookieName, cookieOptions);
      res.clearCookie(cookieName, previousCookieOptions);
    }
    return res.status(result.status).json({ message: result.message });
  }

  return res.status(result.status).json(result);
}

exports.login = async (req, res) => {
  try {
    const result = await authService.login(
      req.body,
      req.cookies[cookieName],
      req.superAdminIds,
    );
    if (!result) {
      return storageFailure(res);
    }
    if (result.success === false) {
      return res.status(result.status).json({ message: result.message, ...(result.code && { code: result.code }) });
    }

    const { session, ...body } = result;
    exports.writeAdminCookie(res, session);
    return handleResponse(res, body);
  } catch {
    return storageFailure(res);
  }
};

exports.getCurrentUser = async (req, res) => {
  try {
    const result = await authService.getCurrentUser(
      req.cookies[cookieName],
      req.superAdminIds,
    );
    return handleResponse(res, result);
  } catch {
    return storageFailure(res);
  }
};

exports.logout = async (req, res) => {
  try {
    const result = await authService.logout(req.cookies[cookieName]);
    if (result?.success) {
      res.clearCookie(cookieName, cookieOptions);
      res.clearCookie(cookieName, previousCookieOptions);
    }
    return handleResponse(res, result);
  } catch {
    return storageFailure(res);
  }
};

exports.listOrganizations = async (req, res) => {
  try {
    const result = await authService.listOrganizations(
      req.organizationQuery,
      req.cookies[cookieName],
      req.superAdminIds,
    );
    return handleResponse(res, result);
  } catch {
    return storageFailure(res);
  }
};

exports.writeAdminCookie = (res, session) => {
  res.cookie(cookieName, session.token, {
    ...cookieOptions,
    ...(session.maxAge !== undefined && { maxAge: session.maxAge }),
  });
  res.clearCookie(cookieName, previousCookieOptions);
};
