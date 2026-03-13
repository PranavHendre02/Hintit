require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { GoogleGenAI } = require("@google/genai");
const { z, number } = require('zod');
const rateLimit = require('express-rate-limit');


//creating schema for zod to validate
const hintit = z.object({

    code: z.string().trim().optional(),
    question: z.string().trim().optional(),
    problem: z.string().trim().optional()

}).refine(data => data.code || data.problem || data.question, {
    message: "At least one of code, problem, or question is required"
});

const app = express();
const PORT = process.env.PORT;

const limiter = rateLimit({
    windowMs: 60 * 1000, // 1 minutes
    limit: 10, // Limit each IP to 10 requests per `window` (here, per 1 minutes).
    standardHeaders: 'draft-8', // draft-6: `RateLimit-*` headers; draft-7 & draft-8: combined `RateLimit` header
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers.
    ipv6Subnet: 56, // Set to 60 or 64 to be less aggressive, or 52 or 48 to be more aggressive
    message: {
        error: "Too many hints 😅 Take a breath and try again in a minute."
    }
})

// Apply the rate limiting middleware to all requests.
app.use(express.json({ limit: "200kb" }))
app.use(cors());


const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
});

const SYSTEM_PROMPT = process.env.SYSTEM_PROMPT;

const MAX_RESPONSE = Number(process.env.MAX_RESPONSE) || 2500;


app.get("/", (req, res) => {
    res.json({ message: "HintIt backend running" });
});


app.post("/hint", limiter, async (req, res) => {

    try {
        const { code, problem, question } = hintit.parse(req.body);

        const checkcode = checkinput(code, 6000);
        const checkproblem = checkinput(problem, 7000);
        const checkquestion = checkinput(question, 1000);

        function checkinput(str, max = 7000) {
            if (!str) {
                return '';
            }
            return str.length > max ? str.slice(0, max) : str;
        }

        //         const userMessage = `
        // Platform / Problem:
        // ${checkproblem || "Not provided"}

        // User code:
        // ${checkcode || "Not provided"}

        // User question:
        // ${checkquestion || "Not provided"}
        // `;
        const userMessage = `
You are analyzing a user's coding problem.

PROBLEM:
${checkproblem || "Not provided"}

USER CODE:
${checkcode || "Not provided"}

USER ISSUE:
${checkquestion || "Not provided"}

The user wants practical debugging help and code improvement hints.
Do NOT give full solution. Give actionable direction and small code hints only.
`;


        function withTimeout(promise, ms = 15000) {
            return Promise.race([
                promise,
                new Promise((_, reject) =>
                    setTimeout(() => reject(new Error("AI timeout")), ms)
                )
            ]);
        }


        const response = await withTimeout(
            ai.models.generateContent({
                model: "gemini-2.5-flash",
                // config: {
                //     temperature: 0.55,
                //     systemInstruction: [{ text: SYSTEM_PROMPT }],
                // },
                config: {
                    temperature: 0.55,
                    topP: 0.9,
                    maxOutputTokens: 1000,
                    systemInstruction: [{ text: SYSTEM_PROMPT }]
                },
                contents: [
                    {
                        role: "user",
                        parts: [{ text: userMessage }],
                    },
                ],
            })
        );

        let reply =
            response.candidates[0].content.parts[0].text;

        if (!reply) {
            return res.status(500).json({ error: "Empty AI response" });
        }

        if (reply.length > MAX_RESPONSE) {
            reply = reply.slice(0, MAX_RESPONSE) + "⚡ HintIt: Try breaking this into smaller parts.";;
        }


        res.json({ hint: reply });

    } catch (err) {
        if (err instanceof z.ZodError) {
            return res.status(400).json({
                error: "Invalid input format",
                details: err.errors
            });
        }

        console.error("Gemini error:", err);
        res.status(500).json({ error: "HintIt brain is tired right now 😵‍💫. Try again in a moment." });
    }
});


app.listen(PORT, () => {
    console.log(`🔥 HintIt backend running at http://localhost:${PORT}`);
});
