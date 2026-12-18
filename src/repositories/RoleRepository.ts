import { Service } from 'typedi';
import { EntityManager } from 'typeorm';
import { SystemRole } from '../constants/roles.constants';
import { Role } from '../models/Role';
import { BaseRepository } from './BaseRepository';

@Service()
export class RoleRepository extends BaseRepository<Role> {
  constructor() {
    super(Role);
  }

  async findByName(name: SystemRole, manager?: EntityManager): Promise<Role | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { name },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'RoleRepository.findByName');
    }
  }

  async findById(id: number, manager?: EntityManager): Promise<Role | null> {
    try {
      return await this.getRepository(manager).findOne({
        where: { id },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'RoleRepository.findById');
    }
  }

  async findAll(manager?: EntityManager): Promise<Role[]> {
    try {
      return await this.getRepository(manager).find({
        order: { id: 'ASC' },
      });
    } catch (error) {
      this.handleDatabaseError(error, 'RoleRepository.findAll');
    }
  }
}
