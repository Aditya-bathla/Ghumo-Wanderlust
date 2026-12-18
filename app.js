// if(process.env.NODE_ENV != "production"){
// require('dotenv').config();
// };
require('dotenv').config();

const express = require("express");
const app = express();
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const ejsMate = require("ejs-mate");
const ExpressError = require("./utils/ExpressErrors.js");
const session  = require("express-session");
const MongoStore = require('connect-mongo').default;
const flash = require("connect-flash");
const passport = require("passport");
const LocalStrategy = require("passport-local");
const User = require("./models/user.js");


const listingsRouter = require("./routes/listing.js");
const reviewRouter = require("./routes/review.js");
const userRouter = require("./routes/user.js");




const dbUrl = process.env.ATLASDB_URL;

async function connectDB() {
    for (let attempt = 1; attempt <= 5; attempt++) {
        try {
            console.log(`MongoDB connection attempt ${attempt}...`);

            await mongoose.connect(dbUrl, {
                serverSelectionTimeoutMS: 15000,
                connectTimeoutMS: 15000
            });

            console.log("Connected to MongoDB Atlas!");
            return true;

        } catch (err) {
            console.log("MongoDB connection failed:", err.message);

            if (attempt === 5) {
                console.log("Could not connect to MongoDB.");
                return false;
            }

            await new Promise(resolve => setTimeout(resolve, 5000));
        }
    }
}

connectDB().then((connected) => {
    if (connected) {
        app.listen(8080, () => {
            console.log("Server is running at 8080");
        });
    }
});

app.set("view engine","ejs");
app.set("views",path.join(__dirname,"views"));
app.use(express.urlencoded({extended: true}));
app.use(methodOverride("_method"));
app.engine('ejs',ejsMate);
app.use(express.static(path.join(__dirname,"/public")));

const store = MongoStore.create({
    mongoUrl: dbUrl,
    crypto: {
        secret: process.env.SECRET,
    },
    touchAfter: 24*3600,
});

store.on("error", ()=>{
    console.log("ERROR in MONGO SESSION STORE", err);
});

const sessionOptions = {
    store,
    secret: process.env.SECRET,
    resave: false,
    saveUninitialized: true,
    cookie : {
        expires: Date.now() + 7 * 24 * 60 * 60 * 1000,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
    },
};

// app.get("/",(req,res)=>{
//     res.send("I'm a ROOT");
// });

app.use(session(sessionOptions));
app.use(flash());

app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

app.use((req,res,next)=>{
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currUser = req.user;
    next();
});
app.use("/", userRouter);
app.use("/listings/:id/reviews" , reviewRouter);
app.use("/listings" , listingsRouter);



app.all("/{*splat}", (req,res,next)=>{
    next(new ExpressError(404,"Page not found!"));
});

app.use((err,req,res,next)=>{
    let {statusCode = 500, message= "Something Went Wrong"} = err;
    res.status(statusCode).render("error.ejs" , { message }); 
    // res.status(statusCode).send(message);
});

// app.listen(8080,()=>{
//     console.log(`Server is running at 8080`);
// });