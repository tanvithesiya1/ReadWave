import { HttpInterceptorFn } from '@angular/common/http';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = sessionStorage.getItem('readwave_token');

  const clone = req.clone({
    withCredentials: true,
    ...(token && {
      setHeaders: {
        Authorization: `Bearer ${token}`
      }
    })
  });

  return next(clone);
};
