import jwt from 'jsonwebtoken';
import { ApiError } from '../utils/ApiError.js';
import httpStatus from 'http-status';

export const auth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new ApiError(httpStatus.UNAUTHORIZED, 'Please authenticate');
    }

    const token = authHeader.split(' ')[1];
    // Use JWT_ACCESS_SECRET or JWT_SECRET
    const secret = process.env.JWT_ACCESS_SECRET || process.env.JWT_SECRET || 'default_secret';
    const payload = jwt.verify(token, secret);
    
    // Attach identification info to the request (Tenant Context)
    req.user = { id: payload.sub, role: payload.role };
    next();
  } catch (error) {
    next(new ApiError(httpStatus.UNAUTHORIZED, 'Invalid or expired token'));
  }
};
