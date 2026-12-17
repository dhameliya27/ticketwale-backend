const CryptoJS = require("crypto-js");
const { nanoid } = require("nanoid");


exports.uniqueNumber = async (type) => {
    const charset = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let preFix = ``
    for (let i = 0; i < 6; i++) {
        preFix += charset.charAt(Math.floor(Math.random() * charset.length));
    }

    var newString = ""
    switch (type) {
        case "user":
            newString = `US${preFix}`
            break;
        case "auth":
            newString = `AUTH_${preFix}`
            break;
        case "org":
            newString = `ORG_${preFix}`
            break;
        case "EVT":
            newString = `EVT_${preFix}`
            break;
        case "zone":
            newString = `ZONE_${preFix}`
            break;
        case "booking":
            newString = `BOOK_${nanoid(6)}`
            break;
        case "ticket":
            newString = `TWT_${nanoid(6)}`
            break;

        default:
            break;
    }
    return newString;
}

exports.encrypt = async (text) => {
    const ciphertext = await CryptoJS.AES.encrypt(text, process.env.SECRET_KEY).toString();
    return ciphertext;
};

exports.decrypt = async (text) => {
    const bytes  = await CryptoJS.AES.decrypt(text, process.env.SECRET_KEY);
    const originalText = await bytes.toString(CryptoJS.enc.Utf8);
    return originalText;
};

exports.decryptApi = async (text) => {
    const bytes  = await CryptoJS.AES.decrypt(text, process.env.SECRET_KEY);
    const originalText = await bytes.toString(CryptoJS.enc.Utf8);
    return originalText;
};

exports.toSlug = function(str) {
  return str
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "");
}