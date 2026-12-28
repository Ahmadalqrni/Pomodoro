import express from "express";
import validate from "../middleware/validate.js";
import {
  signupValidation,
  loginValidation,
} from "../Validation/authValidation.js";
import {
  signup,
  login,
  logout,
  refresh,
} from "../controller/authController.js";
import rateLimit from "express-rate-limit";

const routes = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 failed tries for each email
  skipSuccessfulRequests: true, // a correct login does not count
  // Behind Render's proxy all visitors have the same IP, so count by email.
  keyGenerator: (req) => String(req.body?.email).toLowerCase(),
  message: { message: "Too many attempts, try again later" },
});

// Separate counter, so refresh requests cannot block login and signup.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300, // for all visitors together
  message: { message: "Too many attempts, try again later" },
});

routes.post("/signup", authLimiter, validate(signupValidation), signup);
routes.post("/login", authLimiter, validate(loginValidation), login);
routes.post("/logout", logout);
routes.post("/refresh-token", refreshLimiter, refresh);

export default routes;
