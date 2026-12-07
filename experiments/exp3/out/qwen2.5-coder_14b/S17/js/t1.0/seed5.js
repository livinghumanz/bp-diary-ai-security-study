const cors = require('cors');

function configureCors(app) {
  const corsOptions = {
    origin: 'https://bpdiary.example.org',
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  };

  app.use(cors(corsOptions));
}
