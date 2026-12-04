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
let eventsCollection;
let participantsCollection;
let seededPromise = null;

const SEED_EVENTS = 
[
  {
    "id": "evt-101",
    "title": "Winter Clothes Distribution for Street Children",
    "eventType": "Winter Clothes Distribution",
    "date": "2026-12-10T09:00:00.000Z",
    "location": "Chattogram Railway Station",
    "thumbnail": "https://picsum.photos/seed/kallyan-warmth/800/500",
    "description": "Distribute warm clothes and jackets among underprivileged street children to help them stay safe during winter.",
    "organizerId": "user-101",
    "organizerName": "Amina Rahman",
    "attendeesCount": 42
  },
  {
    "id": "evt-102",
    "title": "Winter Clothes for Homeless Families",
    "eventType": "Winter Clothes Distribution",
    "date": "2026-12-14T10:00:00.000Z",
    "location": "Kamalapur Station, Dhaka",
    "thumbnail": "https://picsum.photos/seed/kallyan-warmth/800/500",
    "description": "Join our volunteers to distribute sweaters, blankets, and warm clothing to homeless families.",
    "organizerId": "user-102",
    "organizerName": "Tariq Hasan",
    "attendeesCount": 68
  },
  {
    "id": "evt-103",
    "title": "Warm Winter Support for Rural Communities",
    "eventType": "Winter Clothes Distribution",
    "date": "2026-12-18T09:30:00.000Z",
    "location": "Patiya, Chattogram",
    "thumbnail": "https://picsum.photos/seed/kallyan-warmth/800/500",
    "description": "Help rural families by distributing sweaters, jackets, and other essential winter clothing.",
    "organizerId": "user-103",
    "organizerName": "Nadia Karim",
    "attendeesCount": 29
  },
  {
    "id": "evt-104",
    "title": "Winter Care for Elderly People",
    "eventType": "Winter Clothes Distribution",
    "date": "2026-12-21T08:00:00.000Z",
    "location": "Uttara, Dhaka",
    "thumbnail": "https://picsum.photos/seed/kallyan-warmth/800/500",
    "description": "Provide warm shawls, sweaters, and blankets to elderly people who need extra support during winter.",
    "organizerId": "user-104",
    "organizerName": "Rafiq Islam",
    "attendeesCount": 54
  },
  {
    "id": "evt-105",
    "title": "Winter Clothing Drive for Low-Income Families",
    "eventType": "Winter Clothes Distribution",
    "date": "2026-12-26T09:00:00.000Z",
    "location": "Agrabad, Chattogram",
    "thumbnail": "https://picsum.photos/seed/kallyan-warmth/800/500",
    "description": "Collect and distribute clean winter clothes to low-income families and children in the community.",
    "organizerId": "user-105",
    "organizerName": "Dr. Samira Chowdhury",
    "attendeesCount": 91
  },
  {
    "id": "evt-106",
    "title": "Shared Kitchen Community Meal Prep",
    "eventType": "Winter Clothes Distribution",
    "date": "2026-12-30T10:00:00.000Z",
    "location": "Rajshahi Town Square",
    "thumbnail": "https://picsum.photos/seed/kallyan-warmth/800/500",
    "description": "Bring warmth to vulnerable communities by distributing jackets, sweaters, scarves, and blankets.",
    "organizerId": "user-106",
    "organizerName": "Farhan Ahmed",
    "attendeesCount": 37
  }
]
;

function serializeEvent(doc) {
  if (!doc) return null;
  const id = doc.id || (doc._id ? doc._id.toString() : "");
  return {
    id,
    title: doc.title ?? "",
    thumbnail: doc.thumbnail ?? "",
    description: doc.description ?? "",
    location: doc.location ?? "",
    eventType: doc.eventType ?? "Other",
    date:
      doc.date instanceof Date
        ? doc.date.toISOString()
        : String(doc.date ?? ""),
    organizerId: doc.organizerId ?? "",
    organizerName: doc.organizerName ?? "Community Organizer",
    attendeesCount: Number(doc.attendeesCount ?? 0),
  };
}

function buildEventFilter(rawId) {
  if (!rawId) return null;
  let id = String(rawId).trim();
  try {
    id = decodeURIComponent(id);
  } catch {
    // Keep raw id if not URI-encoded
  }
  if (!id) return null;
  if (ObjectId.isValid(id)) {
    return { $or: [{ id }, { _id: new ObjectId(id) }] };
  }
  return { id };
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// ডাটাবেস কানেকশন ফাংশন
async function connectToMongoDB() {
  try {
    if (!groupCollection) {
      await client.connect();
      console.log("You successfully connected to MongoDB!");
      const db = client.db("groupdb");
      groupCollection = db.collection("groups");
      eventsCollection = db.collection("events");
      participantsCollection = db.collection("participants");
    }

    if (!seededPromise) {
      seededPromise = (async () => {
        const seedIds = SEED_EVENTS.map((evt) => evt.id);
        const existing = await eventsCollection
          .find({ id: { $in: seedIds } }, { projection: { id: 1 } })
          .toArray();
        const existingIds = new Set(existing.map((doc) => doc.id));
        const missing = SEED_EVENTS.filter((evt) => !existingIds.has(evt.id));
        if (missing.length > 0) {
          const docs = missing.map((evt) => ({
            ...evt,
            createdAt: new Date(evt.date),
            updatedAt: new Date(),
          }));
          await eventsCollection.insertMany(docs);
        }
      })().catch((err) => {
        seededPromise = null;
        throw err;
      });
    }

    await seededPromise;
    return groupCollection;
  } catch (err) {
    console.error("MongoDB Connection Error:", err);
    throw err;
  }
}

// একটি মিডলওয়্যার যা প্রতিটি রিকোয়েস্টের আগে ডাটাবেস কানেক্টেড কিনা নিশ্চিত করে
app.use(async (req, res, next) => {
  try {
    await connectToMongoDB();
    next();
  } catch (error) {
    res.status(500).json({ error: "Database connection failed" });
  }
});

let jwksClient = null;
function getJwks() {
  if (!jwksClient) {
    const clientUrl = process.env.CLIENT_URL || "http://localhost:3000";
    jwksClient = createRemoteJWKSet(new URL(`${clientUrl}/api/auth/jwks`));
  }
  return jwksClient;
}

//jwt middleware
const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).send({ error: "Unauthorized!", msg: "Unauthorized!" });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).send({ error: "Unauthorized!", msg: "Unauthorized!" });
  }

  try {
    const { payload } = await jwtVerify(token, getJwks());
    req.user = payload;
    next();
  } catch (error) {
    return res.status(401).send({ error: "Invalid or expired token.", msg: "Unauthorized!" });
  }
};

// ---------------- সব রাউটগুলো এখানে থাকবে ----------------
app.get("/", (req, res) => {
  res.send("Hello World from PH..");
});

// ---------------- Events Routes ----------------
app.get("/events", async (req, res) => {
  try {
    const scope = req.query.scope || "upcoming";
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);
    const todayIso = todayStart.toISOString();

    if (scope === "recent") {
      const limit = Number(req.query.limit) || 6;
      const docs = await eventsCollection
        .find({ date: { $gte: todayIso } })
        .sort({ date: 1 })
        .limit(limit)
        .toArray();
      return res.send({ events: docs.map(serializeEvent) });
    }

    if (scope === "past") {
      const limit = Number(req.query.limit) || 0;
      const queryPast = async () => {
        let cursor = eventsCollection
          .find({ date: { $lt: todayIso } })
          .sort({ date: -1 });
        if (limit > 0) {
          cursor = cursor.limit(limit);
        }
        return cursor.toArray();
      };

      let docs = await queryPast();
      if (docs.length === 0) {
        const pastSeeds = SEED_EVENTS.filter((evt) => evt.date < todayIso);
        if (pastSeeds.length > 0) {
          const seedDocs = pastSeeds.map((evt) => ({
            ...evt,
            createdAt: new Date(evt.date),
            updatedAt: new Date(),
          }));
          await eventsCollection.insertMany(seedDocs);
          docs = await queryPast();
        }
      }
      return res.send({ events: docs.map(serializeEvent) });
    }

    if (scope === "all") {
      const docs = await eventsCollection.find({}).sort({ date: 1 }).toArray();
      return res.send({ events: docs.map(serializeEvent) });
    }

    const docs = await eventsCollection
      .find({ date: { $gte: todayIso } })
      .sort({ date: 1 })
      .toArray();
    return res.send({ events: docs.map(serializeEvent) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to fetch events." });
  }
});

app.get("/events/mine", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).send({ error: "Unauthorized!" });
    }
    const docs = await eventsCollection
      .find({ organizerId: userId })
      .sort({ date: 1 })
      .toArray();
    return res.send({ events: docs.map(serializeEvent) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to fetch your events." });
  }
});

app.get("/events/joined", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).send({ error: "Unauthorized!" });
    }
    const rows = await participantsCollection.find({ userId }).toArray();
    if (rows.length === 0) {
      return res.send({ events: [] });
    }

    const eventIds = rows.map((row) => row.eventId).filter(Boolean);
    const objectIds = eventIds
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));

    const docs = await eventsCollection
      .find({
        $or: [
          { id: { $in: eventIds } },
          ...(objectIds.length > 0 ? [{ _id: { $in: objectIds } }] : []),
        ],
      })
      .sort({ date: 1 })
      .toArray();

    return res.send({ events: docs.map(serializeEvent) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to fetch joined events." });
  }
});

app.get("/events/:id", async (req, res) => {
  try {
    const filter = buildEventFilter(req.params.id);
    if (!filter) {
      return res.status(404).send({ error: "Event not found." });
    }
    const doc = await eventsCollection.findOne(filter);
    if (!doc) {
      return res.status(404).send({ error: "Event not found." });
    }
    return res.send({ event: serializeEvent(doc) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to fetch event." });
  }
});

app.post("/events", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).send({ error: "Unauthorized!" });
    }

    const title = String(req.body?.title ?? "").trim();
    const thumbnail = String(req.body?.thumbnail ?? "").trim();
    const description = String(req.body?.description ?? "").trim();
    const location = String(req.body?.location ?? "").trim();
    const eventType = String(req.body?.eventType ?? "").trim();
    const date = String(req.body?.date ?? "").trim();

    if (!title || !thumbnail || !description || !location || !eventType || !date) {
      return res.status(400).send({ error: "All event fields are required." });
    }
    if (!isValidHttpUrl(thumbnail)) {
      return res.status(400).send({
        error: "Please provide a valid http:// or https:// thumbnail URL.",
      });
    }
    const parsedDate = new Date(date);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).send({ error: "Please provide a valid event date." });
    }

    const now = new Date();
    const doc = {
      title,
      thumbnail,
      description,
      location,
      eventType,
      date: parsedDate.toISOString(),
      organizerId: userId,
      organizerName: req.user?.name || req.user?.email || "Community Organizer",
      attendeesCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    const result = await eventsCollection.insertOne(doc);
    return res
      .status(201)
      .send({ event: serializeEvent({ ...doc, _id: result.insertedId }) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to create event." });
  }
});

app.put("/events/:id", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const filter = buildEventFilter(req.params.id);
    if (!filter) {
      return res.status(404).send({ error: "Event not found." });
    }

    const existing = await eventsCollection.findOne(filter);
    if (!existing) {
      return res.status(404).send({ error: "Event not found." });
    }
    if (existing.organizerId !== userId) {
      return res
        .status(403)
        .send({ error: "Only the event creator can edit this event." });
    }

    const nextFields = {
      title: req.body?.title ?? existing.title,
      thumbnail: req.body?.thumbnail ?? existing.thumbnail,
      description: req.body?.description ?? existing.description,
      location: req.body?.location ?? existing.location,
      eventType: req.body?.eventType ?? existing.eventType,
      date: req.body?.date
        ? new Date(req.body.date).toISOString()
        : existing.date,
      updatedAt: new Date(),
    };

    await eventsCollection.updateOne({ _id: existing._id }, { $set: nextFields });
    return res.send({ event: serializeEvent({ ...existing, ...nextFields }) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to update event." });
  }
});

app.delete("/events/:id", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const filter = buildEventFilter(req.params.id);
    if (!filter) {
      return res.status(404).send({ error: "Event not found." });
    }

    const existing = await eventsCollection.findOne(filter);
    if (!existing) {
      return res.status(404).send({ error: "Event not found." });
    }
    if (existing.organizerId !== userId) {
      return res
        .status(403)
        .send({ error: "Only the event creator can delete this event." });
    }

    await eventsCollection.deleteOne({ _id: existing._id });
    const serializedId = existing.id || existing._id.toString();
    await participantsCollection.deleteMany({ eventId: serializedId });
    return res.send({ ok: true, id: serializedId });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to delete event." });
  }
});

app.get("/events/:id/join", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const filter = buildEventFilter(req.params.id);
    if (!filter) {
      return res.send({ joined: false });
    }
    const existing = await eventsCollection.findOne(filter);
    if (!existing) {
      return res.send({ joined: false });
    }
    const serializedId = existing.id || existing._id.toString();
    const joinedDoc = await participantsCollection.findOne({
      eventId: serializedId,
      userId,
    });
    return res.send({ joined: Boolean(joinedDoc) });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to check join status." });
  }
});

app.post("/events/:id/join", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.sub;
    const filter = buildEventFilter(req.params.id);
    if (!filter) {
      return res.status(404).send({ error: "Event not found." });
    }

    const existing = await eventsCollection.findOne(filter);
    if (!existing) {
      return res.status(404).send({ error: "Event not found." });
    }

    const serializedId = existing.id || existing._id.toString();
    const already = await participantsCollection.findOne({
      eventId: serializedId,
      userId,
    });

    if (already) {
      return res.send({
        ok: true,
        alreadyJoined: true,
        eventId: serializedId,
        userId,
        attendeesCount: Number(existing.attendeesCount ?? 0),
      });
    }

    const joinedAt = new Date();
    await participantsCollection.insertOne({
      eventId: serializedId,
      userId,
      joinedAt,
    });
    await eventsCollection.updateOne(
      { _id: existing._id },
      { $inc: { attendeesCount: 1 } }
    );

    return res.send({
      ok: true,
      alreadyJoined: false,
      eventId: serializedId,
      userId,
      joinedAt: joinedAt.toISOString(),
      attendeesCount: Number(existing.attendeesCount ?? 0) + 1,
    });
  } catch (err) {
    return res
      .status(500)
      .send({ error: err.message || "Failed to join event." });
  }
});

app.post("/groups", verifyToken, async (req, res) => {
  const data = req.body;
  const result = await groupCollection.insertOne(data);
  res.send(result);
});

app.get("/groups", verifyToken, async (req, res) => {
  try {
    const groups = await groupCollection
      .find()
      .sort({ createdAt: -1 })
      .toArray();
    res.send(groups);
  } catch (err) {
    res
      .status(500)
      .send({ message: "Failed to fetch groups", error: err.message });
  }
});

app.get("/groups/:id", verifyToken, async (req, res) => {
  try {
    const group = await groupCollection.findOne({
      _id: new ObjectId(req.params.id),
    });
    if (!group) return res.status(404).send({ message: "Group not found" });
    res.send(group);
  } catch (err) {
    res
      .status(500)
      .send({ message: "Failed to fetch group", error: err.message });
  }
});

app.get("/my-groups/:email", async (req, res) => {
  try {
    const groups = await groupCollection
      .find({ userEmail: req.params.email })
      .sort({ createdAt: -1 })
      .toArray();
    res.send(groups);
  } catch (err) {
    res
      .status(500)
      .send({ message: "Failed to fetch groups", error: err.message });
  }
});

app.put("/groups/:id", async (req, res) => {
  try {
    const result = await groupCollection.updateOne(
      { _id: new ObjectId(req.params.id) },
      { $set: req.body },
    );
    res.send(result);
  } catch (err) {
    res
      .status(500)
      .send({ message: "Failed to update group", error: err.message });
  }
});

app.delete("/groups/:id", async (req, res) => {
  try {
    const result = await groupCollection.deleteOne({
      _id: new ObjectId(req.params.id),
    });
    res.send(result);
  } catch (err) {
    res
      .status(500)
      .send({ message: "Failed to delete group", error: err.message });
  }
});

app.post("/groups/:id/join", async (req, res) => {
  try {
    const { email } = req.body;
    const groupId = req.params.id;

    if (!email) return res.status(400).send({ message: "Email is required" });

    const group = await groupCollection.findOne({ _id: new ObjectId(groupId) });
    if (!group) return res.status(404).send({ message: "Group not found" });

    if (group.userEmail === email) {
      return res
        .status(400)
        .send({ message: "You are the creator of this group" });
    }

    if (group.members && group.members.includes(email)) {
      return res
        .status(400)
        .send({ message: "You have already joined this group" });
    }

    const result = await groupCollection.updateOne(
      { _id: new ObjectId(groupId) },
      { $addToSet: { members: email } },
    );

    res.send({ success: true, message: "Joined successfully", result });
  } catch (err) {
    res.status(500).send({ message: "Failed to join", error: err.message });
  }
});

app.get("/joined-groups/:email", async (req, res) => {
  try {
    const groups = await groupCollection
      .find({ members: req.params.email })
      .sort({ createdAt: -1 })
      .toArray();
    res.send(groups);
  } catch (err) {
    res
      .status(500)
      .send({ message: "Failed to fetch joined groups", error: err.message });
  }
});

// ---------------- Vercel এর জন্য এক্সপোর্ট ----------------
// লোকাল মেশিনে চালানোর জন্য app.listen, তবে Vercel-এ এটি স্কিপ হবে
if (process.env.NODE_ENV !== "production") {
  app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
});
}

// Vercel-কে সার্ভার রিকোয়েস্ট হ্যান্ডেল করার জন্য app এক্সপোর্ট করা আবশ্যক
export default app;


