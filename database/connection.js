const mongoose = require("mongoose");
const dbUrl = process.env.DB_URL
mongoose.set('strictQuery', false);
mongoose.connect(dbUrl)
.then(() => {
    console.log("Connection SuccessFully");
})
.catch((err) => {
    console.log(err);
    console.log("Not Connected Database!");
})



// database.js
// const mongoose = require("mongoose");

// let cachedConnection = null;

// const ConnectDb = async () => {
//   try {
//     if (cachedConnection) return cachedConnection;

//     const dbUrl = process.env.DB_URL;
//     if (!dbUrl) throw new Error("Db environment variable is not set");

//     cachedConnection = await mongoose.connect(dbUrl)
//         .then(() => {
//             console.log("Connection SuccessFully");
//         })
//         .catch((err) => {
//             console.log(err);
//             console.log("Not Connected Database!");
//         })
//     console.log("the db successfully connected");
//     return cachedConnection;
//   } catch (error) {
//     console.log("the Error Would be", error);
//   }
// };

// module.exports = { ConnectDb };