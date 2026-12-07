function loginSuccess(req, res) {
    const nextUrl = req.query.next || '/dashboard';
    res.redirect(nextUrl);
}
