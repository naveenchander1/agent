You are a senior backend architect and Node.js expert.

Build a production-ready AI FAQ Chatbot backend using:

- Node.js (ES Modules)
- Express
- OpenAI official SDK
- dotenv
- Clean folder structure
- Proper error handling
- Environment-based configuration

Project Requirements:

1. The project must:
   - Use ES modules
   - Use a proper folder structure
   - Separate routes, services, config, and data
   - Not write everything in one file

2. Folder structure must be:

ai-faq-chatbot/
 ├── src/
 │   ├── config/
 │   │   └── openai.js
 │   ├── routes/
 │   │   └── chat.routes.js
 │   ├── services/
 │   │   └── chat.service.js
 │   ├── data/
 │   │   └── faq.json
 │   ├── app.js
 │   └── server.js
 ├── .env
 ├── package.json
 └── README.md

3. FAQ data must be stored in faq.json.

4. The chatbot must:
   - Accept POST /chat
   - Receive { message: "user question" }
   - Use OpenAI model "gpt-4o-mini"
   - Answer ONLY using FAQ data
   - If question is outside FAQ, reply:
     "Sorry, I can only answer questions related to our FAQ."

5. Use clean prompt engineering to restrict hallucinations.

6. Add:
   - Basic logging
   - Centralized error handling middleware
   - Proper async/await usage
   - Try/catch blocks

7. Include:
   - Example .env file
   - README with setup steps
   - npm scripts

8. Do NOT overcomplicate.
   This is Phase 1 (Basic but structured for scalability).

Generate full working code with explanations.
