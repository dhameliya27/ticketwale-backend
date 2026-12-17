require("dotenv").config({})

const config = {
	ENV: "local",
	msgAuthkey: process.env.MSG91_AUTH_KEY,
	msgTemplateId: process.env.MSG91_TEMPLATE_ID
};
module.exports = config;
