
require("dotenv").config();

const mongoose = require("mongoose");
const mbxGeocoding = require("@mapbox/mapbox-sdk/services/geocoding");

const initdata = require("./data.js");
const Listing = require("../models/listing.js");
const User = require("../models/user.js");

const geocodingClient = mbxGeocoding({
    accessToken: process.env.MAP_TOKEN
});

const MONGO_URL = process.env.ATLASDB_URL;
const OWNER_ID = "6b25000fc3ca03bdd77fa325";

function getCategory(listing) {
    const text =
        `${listing.title} ${listing.description}`.toLowerCase();

    if (/mountain|hill|alpine|ski|banff|aspen|highlands/.test(text))
        return "Mountains";

    if (/pool|swimming/.test(text))
        return "Amazing Pools";

    if (/castle|palace/.test(text))
        return "Castles";

    if (/camp|tent|safari|serengeti/.test(text))
        return "Camping";

    if (/farm|countryside|cottage|cotswolds/.test(text))
        return "Farms";

    if (/boat|yacht|sail|fiji/.test(text))
        return "Boats";

    if (/igloo|dome/.test(text))
        return "Domes";

    if (/arctic|ice|snow/.test(text))
        return "Arctic";

    if (/room|apartment|villa|cabin|bungalow/.test(text))
        return "Rooms";

    if (/city|tokyo|new york|amsterdam|dubai|boston|florence/.test(text))
        return "Iconic Cities";

    return "Trending";
}

async function initDB() {
    try {
        if (!MONGO_URL || !process.env.MAP_TOKEN) {
            throw new Error("ATLASDB_URL or MAP_TOKEN is missing in .env");
        }

        await mongoose.connect(MONGO_URL, {
    autoSelectFamily: false
});
        console.log("Connected to Atlas!");

        const owner = await User.findById(OWNER_ID);

        if (!owner) {
            throw new Error("Your owner account was not found in Atlas.");
        }

        const existingTitles = await Listing.find({
            title: { $in: initdata.data.map(item => item.title) }
        }).distinct("title");

        const newListings = [];

        for (const item of initdata.data) {
            if (existingTitles.includes(item.title)) {
                console.log(`Already exists: ${item.title}`);
                continue;
            }

            const response = await geocodingClient.forwardGeocode({
                query: `${item.location}, ${item.country}`,
                limit: 1
            }).send();

            const features = response.body.features;

            if (!features || features.length === 0) {
                throw new Error(
                    `Could not find coordinates for ${item.location}, ${item.country}. No listings were inserted.`
                );
            }

            newListings.push({
                ...item,
                owner: owner._id,
                category: getCategory(item),
                geometry: {
                    type: "Point",
                    coordinates: features[0].geometry.coordinates
                }
            });
        }

        if (newListings.length > 0) {
            await Listing.insertMany(newListings);
        }

        console.log(`Successfully added ${newListings.length} listings!`);
        console.log("Existing listings were preserved.");

    } catch (error) {
        console.error("Initialization failed:", error.message);
    } finally {
        await mongoose.disconnect();
        console.log("Database disconnected.");
    }
}

initDB();
