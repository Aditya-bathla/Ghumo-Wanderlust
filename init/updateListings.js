
const mongoose = require("mongoose");
const Listing = require("../models/listing");
const User = require("../models/user");
require("dotenv").config();

const mbxGeocoding = require("@mapbox/mapbox-sdk/services/geocoding");

const geocodingClient = mbxGeocoding({
    accessToken: process.env.MAP_TOKEN
});

const MONGO_URL = "mongodb://127.0.0.1:27017/wanderlust";

// Assign categories based on listing title and description
function getCategory(listing) {
    const text = `${listing.title} ${listing.description}`.toLowerCase();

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

    if (/room|apartment|villa|cabin|bungalow/.test(text))
        return "Rooms";

    if (/city|tokyo|new york|amsterdam|dubai|boston|florence/.test(text))
        return "Iconic Cities";

    return "Trending";
}

async function updateListings() {
    try {
        await mongoose.connect(MONGO_URL);
        console.log("Connected to MongoDB!");

        // Find your existing user
        const users = await User.find({});

        if (users.length === 0) {
            throw new Error("No users found. Please register an account first.");
        }

        console.log("\nAvailable users:");

        users.forEach((user, index) => {
            console.log(`${index + 1}. Username: ${user.username}, ID: ${user._id}`);
        });

        // Set the username of the account that should own the listings
        const OWNER_USERNAME = "adi";

        const owner = await User.findOne({ username: OWNER_USERNAME });

        if (!owner) {
            throw new Error("Owner account not found. Check OWNER_USERNAME.");
        }

        const listings = await Listing.find({});
        console.log(`\nFound ${listings.length} listings.`);

        let updated = 0;
        let failedGeocoding = 0;

        for (const listing of listings) {
            let changed = false;

            // Add owner if missing
            if (!listing.owner) {
                listing.owner = owner._id;
                changed = true;
            }

            // Add category if missing
            if (!listing.category) {
                listing.category = getCategory(listing);
                changed = true;
            }

            // Generate coordinates if missing
            if (
                !listing.geometry ||
                !listing.geometry.coordinates ||
                listing.geometry.coordinates.length !== 2
            ) {
                try {
                    const response = await geocodingClient.forwardGeocode({
                        query: `${listing.location}, ${listing.country}`,
                        limit: 1
                    }).send();

                    const features = response.body.features;

                    if (features.length > 0) {
                        listing.geometry = features[0].geometry;
                        changed = true;
                    } else {
                        failedGeocoding++;
                        console.log(`Location not found: ${listing.location}, ${listing.country}`);
                    }
                } catch (error) {
                    failedGeocoding++;
                    console.log(`Geocoding failed for ${listing.title}: ${error.message}`);
                }
            }

            if (changed) {
                await listing.save();
                updated++;
                console.log(`Updated: ${listing.title}`);
            }
        }

        console.log("\nMigration completed!");
        console.log(`Total listings: ${listings.length}`);
        console.log(`Updated listings: ${updated}`);
        console.log(`Geocoding failures: ${failedGeocoding}`);

    } catch (error) {
        console.error("Migration error:", error);
    } finally {
        await mongoose.disconnect();
        console.log("MongoDB disconnected.");
    }
}

updateListings();
