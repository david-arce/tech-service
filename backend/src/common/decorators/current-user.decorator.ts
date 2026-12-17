import { createParamDecorator, ExecutionContext } from '@nestjs/common';

// Uso en un controlador: findMine(@CurrentUser() user: JwtPayload) { ... }
export const CurrentUser = createParamDecorator(
  (data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
