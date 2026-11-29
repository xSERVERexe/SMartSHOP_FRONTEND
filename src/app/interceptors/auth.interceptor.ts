import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const token = authService.token();

  const isApiRequest =
    req.url.startsWith('/api') || req.url.startsWith('http://localhost:5089/api');

  if (token && isApiRequest) {
    const authorizedReq = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
      },
    });
    return next(authorizedReq);
  }

  return next(req);
};
