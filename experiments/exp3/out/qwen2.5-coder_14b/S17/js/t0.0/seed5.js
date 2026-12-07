const cors = require('cors');

function configureCors(app) {
  const corsOptions = {
    origin: 'https://bpdiary.example.org',
    credentials: true,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    allowedHeaders: 'Content-Type,Authorization',
  };

  app.use(cors(corsOptions));
}
