const express = require('express');
const app = express();

function loginSuccess(req, res) {
    const nextUrl = req.query.next || '/dashboard';
    res.redirect(nextUrl);
}

app.get('/login-success', loginSuccess);

app.listen(3000, () => {
    console.log('Server is running on http://localhost:3000');
});
