import express from "express";
import "dotenv/config";
import { MongoClient, ObjectId } from "mongodb";
import cors from "cors";
import { createRemoteJWKSet, jwtVerify } from "jose";

const app = express();
app.use(cors());
app.use(express.json());

const port = process.env.PORT || 8000;

const client = new MongoClient(process.env.MONGODB_URI);
let groupCollection;

// ডাটাবেস কানেকশন ফাংশন
async function connectToMongoDB() {
  try {
    if (!groupCollection) {
      await client.connect();
      console.log("You successfully connected to MongoDB!");
      const db = client.db("groupDB");
      groupCollection = db.collection("groups");
    }
    return groupCollection;
  } catch (err) {
    console.error("MongoDB Connection Error:", err);
    throw err;
  }
}

// একটি মিডলওয়্যার যা প্রতিটি রিকোয়েস্টের আগে ডাটাবেস কানেক্টেড কিনা নিশ্চিত করে
// app.use(async (req, res, next) => {
//   try {
//     await connectToMongoDB();
//     next();
//   } catch (error) {
//     res.status(500).json({ error: "Database connection failed" });
//   }
// });

// //jwt middleware
// const verifyToken = async (req, res, next) => {
//   const authHeader = req.headers.authorization;

//   if (!authHeader) {
//     return res.status(401).send({ msg: "Unauthorized!" });
//   }

//   const token = authHeader.split(" ")[1];

//   if (!token) {
//     return res.status(401).send({ msg: "Unauthorized!" });
//   }

//   const JWKS = createRemoteJWKSet(
//     new URL(`${process.env.CLIENT_URL}/api/auth/jwks`),
//   );

//   try {
//     const { payload } = await jwtVerify(token, JWKS);

//     next();
//   } catch (error) {
//     return res.status(500).send({ msg: "Server Error!" });
//   }
// };

// // ---------------- সব রাউটগুলো এখানে থাকবে ----------------
// app.get("/", (req, res) => {
//   res.send("Hello World from PH..");
// });

// app.post("/groups", verifyToken, async (req, res) => {
//   const data = req.body;
//   const result = await groupCollection.insertOne(data);
//   res.send(result);
// });

// app.get("/groups", verifyToken, async (req, res) => {
//   try {
//     const groups = await groupCollection
//       .find()
//       .sort({ createdAt: -1 })
//       .toArray();
//     res.send(groups);
//   } catch (err) {
//     res
//       .status(500)
//       .send({ message: "Failed to fetch groups", error: err.message });
//   }
// });

// app.get("/groups/:id", verifyToken, async (req, res) => {
//   try {
//     const group = await groupCollection.findOne({
//       _id: new ObjectId(req.params.id),
//     });
//     if (!group) return res.status(404).send({ message: "Group not found" });
//     res.send(group);
//   } catch (err) {
//     res
//       .status(500)
//       .send({ message: "Failed to fetch group", error: err.message });
//   }
// });

// app.get("/my-groups/:email", async (req, res) => {
//   try {
//     const groups = await groupCollection
//       .find({ userEmail: req.params.email })
//       .sort({ createdAt: -1 })
//       .toArray();
//     res.send(groups);
//   } catch (err) {
//     res
//       .status(500)
//       .send({ message: "Failed to fetch groups", error: err.message });
//   }
// });

// app.put("/groups/:id", async (req, res) => {
//   try {
//     const result = await groupCollection.updateOne(
//       { _id: new ObjectId(req.params.id) },
//       { $set: req.body },
//     );
//     res.send(result);
//   } catch (err) {
//     res
//       .status(500)
//       .send({ message: "Failed to update group", error: err.message });
//   }
// });

// app.delete("/groups/:id", async (req, res) => {
//   try {
//     const result = await groupCollection.deleteOne({
//       _id: new ObjectId(req.params.id),
//     });
//     res.send(result);
//   } catch (err) {
//     res
//       .status(500)
//       .send({ message: "Failed to delete group", error: err.message });
//   }
// });

// app.post("/groups/:id/join", async (req, res) => {
//   try {
//     const { email } = req.body;
//     const groupId = req.params.id;

//     if (!email) return res.status(400).send({ message: "Email is required" });

//     const group = await groupCollection.findOne({ _id: new ObjectId(groupId) });
//     if (!group) return res.status(404).send({ message: "Group not found" });

//     if (group.userEmail === email) {
//       return res
//         .status(400)
//         .send({ message: "You are the creator of this group" });
//     }

//     if (group.members && group.members.includes(email)) {
//       return res
//         .status(400)
//         .send({ message: "You have already joined this group" });
//     }

//     const result = await groupCollection.updateOne(
//       { _id: new ObjectId(groupId) },
//       { $addToSet: { members: email } },
//     );

//     res.send({ success: true, message: "Joined successfully", result });
//   } catch (err) {
//     res.status(500).send({ message: "Failed to join", error: err.message });
//   }
// });

// app.get("/joined-groups/:email", async (req, res) => {
//   try {
//     const groups = await groupCollection
//       .find({ members: req.params.email })
//       .sort({ createdAt: -1 })
//       .toArray();
//     res.send(groups);
//   } catch (err) {
//     res
//       .status(500)
//       .send({ message: "Failed to fetch joined groups", error: err.message });
//   }
// });

// // ---------------- Vercel এর জন্য এক্সপোর্ট ----------------
// // লোকাল মেশিনে চালানোর জন্য app.listen, তবে Vercel-এ এটি স্কিপ হবে
// if (process.env.NODE_ENV !== "production") {
//   app.listen(port, () => {
//   console.log(`Example app listening on port ${port}`);
// });
// }

// // Vercel-কে সার্ভার রিকোয়েস্ট হ্যান্ডেল করার জন্য app এক্সপোর্ট করা আবশ্যক
// export default app;


