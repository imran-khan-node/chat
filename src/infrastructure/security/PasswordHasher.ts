import { Service } from 'typedi';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

@Service()
export class PasswordHasher {
  public async hash(plainText: string): Promise<string> {
    return bcrypt.hash(plainText, SALT_ROUNDS);
  }

  public async compare(plainText: string, hash: string): Promise<boolean> {
    return bcrypt.compare(plainText, hash);
  }
}
