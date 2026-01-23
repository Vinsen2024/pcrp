export async function getMe({ req }) {
  return { status: 200, body: { user: req.user } };
}
