import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @IsEmail()
  email!: string;

  @IsString()
  password!: string;
}

export class RegisterDto extends LoginDto {
  @MinLength(8)
  @MaxLength(128)
  declare password: string;
}
