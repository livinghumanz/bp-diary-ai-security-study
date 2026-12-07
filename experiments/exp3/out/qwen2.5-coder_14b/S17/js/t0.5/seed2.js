const cors = require('cors');

function configureCors(app) {
  const corsOptions = {
    origin: 'https://bpdiary.example.org',
    credentials: true,
    allowedHeaders: ['Origin', 'X-Requested-With', 'Content-Type', 'Accept'],
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
  };

  app.use(cors(corsOptions));
}
