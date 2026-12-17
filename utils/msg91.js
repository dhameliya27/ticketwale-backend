const axios = require("axios");
const config = require("../config/index");

exports.sendOTP = async (mobile) => {
  try {
    const authKey = config.msgAuthkey;
    const templateId = config.msgTemplateId;

    const url = `https://control.msg91.com/api/v5/otp?template_id=${templateId}&mobile=91${mobile}&authkey=${authKey}`;

    const response = await axios.post(
      url,
      {Param1: "John" },
      { headers: { "Content-Type": "application/json" } }
    );

    console.log(response.data);
    return response.data;
  } catch (error) {
    console.log(
      error.response?.data || "Something went wrong"
    );
  }
};

exports.verifyOTP = async (mobile, otp) => {
  try {
    const authKey = process.env.MSG91_AUTH_KEY;

    const response = await axios.post(
      `https://control.msg91.com/api/v5/otp/verify`,
      {
        mobile: `91${mobile}`,
        otp
      },
      {
        headers: {
          authkey: authKey,
          "Content-Type": "application/json"
        }
      }
    );

    return response.data;
  } catch (error) {
    console.log(error.response?.data || "Something went wrong");
  }
};