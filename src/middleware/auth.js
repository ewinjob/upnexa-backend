import jwt from 'jsonwebtoken';
import User from '../models/User.js';

export async function protect(req, res, next) {
  const header = req.headers.authorization || '';

  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Please log in to continue.' });
  }

  try {
    const token = header.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id);

    if (!user) {
      return res
        .status(401)
        .json({ message: 'Your session is no longer valid. Please log in again.' });
    }

    if (user.status === 'suspended') {
      return res
        .status(403)
        .json({ message: 'This account has been suspended. Please contact support.' });
    }

    req.user = user;
    next();
  } catch {
    return res
      .status(401)
      .json({ message: 'Your session has expired. Please log in again.' });
  }
}
