import { IsString, MaxLength, IsUrl } from 'class-validator';

export class CreateLinkDto {
  @IsString()
  @MaxLength(2048)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  url!: string;
}
