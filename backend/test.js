const { MongoClient } = require("mongodb");

const uri = process.env.MONGO_URI || "mongodb+srv://mahekkahar_db_user:Dr88l0BuvySdqG8h@budgetbuddycluster.x3nn94m.mongodb.net/budgetbuddy?retryWrites=true&w=majority&appName=BudgetBuddyCluster";

async function test() {
  const client = new MongoClient(uri);

  try {
    await client.connect();
    console.log("✅ Connected successfully!");
    await client.close();
  } catch (err) {
    console.error(err);
  }
}

test();