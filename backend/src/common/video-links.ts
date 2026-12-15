import { applyDecorators } from '@nestjs/common';
import { IsArray, IsOptional, IsUrl, Matches } from 'class-validator';

export function VideoLinks() {
  return applyDecorators(
    IsOptional(),
    IsArray(),
    Matches(/^https?:\/\/[^\s]+$/i, { each: true }),
    IsUrl(
      { protocols: ['http', 'https'], require_protocol: true },
      { each: true },
    ),
  );
}

export function safeVideoLinks(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(
        (url) =>
          typeof url === 'string' &&
          /^https?:\/\/[^\s]+$/i.test(url) &&
          URL.canParse(url),
      )
    : [];
}
