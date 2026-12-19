import { Injectable } from '@nestjs/common';
import { PostgrestError, UserResponse } from '@supabase/supabase-js';
import { PinoLogger } from 'nestjs-pino';
import { Company } from 'src/companies/entities/company.entity';
import { SupabaseService } from 'src/supabase/supabase.service';
import { logSafe } from '../logging/log-safe';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User, UserRole } from './entities/user.entity';
import { CreateUser, UserWithCompany } from './types';

@Injectable()
export class UsersRepository {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(UsersRepository.name);
  }

  async findOne(id: string): Promise<{
    data: UserWithCompany | null;
    error: PostgrestError | null;
  }> {
    this.logger.info(`findOne user with id ${id}`);
    return await this.supabase.client
      .from('user_profiles')
      .select(
        `*,
        companies (
          id,
          name,
          logo_url,
          colors,
          is_premium,
          currency,
          is_active,
          tagline,
          bank_details,
          high_value_threshold,
          abono_reserva_pct,
          condiciones_reserva,
          banner_url,
          whatsapp,
          instagram,
          facebook,
          sitio_web,
          minimo_personas_formulario,
          enlace_reservas,
          enlace_carta,
          modulos_propios,
          plan,
          estado_plan,
          prueba_vence
        )
        `,
      )
      .eq('user_id', id)
      .single();
  }

  async findAll(companyId: Company['id'] | undefined, role?: UserRole) {
    this.logger.info(`findAll users with companyId ${companyId}`);
    const query = this.supabase.client.from('user_profiles').select('*');
    if (companyId) {
      query.eq('company_id', companyId);
    }
    if (role) {
      query.eq('role', role);
    }
    const { data, error } = await query;
    if (error) throw error;
    return data as User[];
  }

  /**
   * El personaje y el color de cada uno de la empresa (migración 167,
   * 27-10-2026). Solo lo que se muestra en el Seguimiento: ni correos ni
   * cargos, porque esta lista la pide cualquier cargo.
   */
  async aparienciasDeEmpresa(companyId: Company['id']) {
    const { data, error } = await this.supabase.client
      .from('user_profiles')
      .select('user_id, full_name, personaje, color')
      .eq('company_id', companyId);
    if (error) throw error;
    return (data ?? []) as Pick<
      User,
      'user_id' | 'full_name' | 'personaje' | 'color'
    >[];
  }

  /** Cambia el personaje o el color de UNA persona: la de la sesión. */
  async updateApariencia(
    userId: User['user_id'],
    companyId: Company['id'],
    cambios: Pick<User, 'personaje' | 'color'>,
  ) {
    return await this.supabase.client
      .from('user_profiles')
      .update(cambios)
      .eq('user_id', userId)
      .eq('company_id', companyId)
      .select('user_id, full_name, personaje, color')
      .maybeSingle();
  }

  /**
   * Cuántos usuarios tiene una empresa. Lo usa el tope de usuarios por
   * plan (paso 3.2, 14-09-2026): cuenta sin traer ni una fila, porque
   * solo importa el número.
   */
  async contarDeEmpresa(companyId: Company['id']): Promise<number> {
    const { count, error } = await this.supabase.client
      .from('user_profiles')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId);
    if (error) throw error;
    return count ?? 0;
  }

  // La cuenta se crea por la puerta ADMINISTRATIVA, nunca con signUp.
  // signUp es la puerta de una persona: deja la sesión del usuario
  // recién creado pegada en el cliente compartido del motor, y desde
  // ese momento TODO el motor consulta la base como ese usuario (rol
  // authenticated) en vez de como servicio — hasta el próximo
  // reinicio. En el laboratorio, con authenticated sin permisos, cada
  // alta dejaba el motor ciego (16-09-2026: así se cazó); en
  // producción pasaba en silencio. email_confirm deja la cuenta lista
  // para entrar de inmediato: la bienvenida la manda el motor aparte.
  async createAuthUser(createUserDto: CreateUserDto): Promise<UserResponse> {
    this.logger.info(
      `createAuthUser with createUserDto ${logSafe(createUserDto)}`,
    );
    return await this.supabase.client.auth.admin.createUser({
      email: createUserDto.email,
      password: createUserDto.password,
      email_confirm: true,
    });
  }

  async createUser(
    createUser: CreateUser,
  ): Promise<{ data: User | null; error: PostgrestError | null }> {
    this.logger.info(`createUser with createUser ${logSafe(createUser)}`);
    return await this.supabase.client
      .from('user_profiles')
      .insert([createUser])
      .select()
      .single();
  }

  async update(
    id: User['id'],
    updateUserDto: UpdateUserDto,
    companyId: Company['id'],
  ): Promise<{ data: User | null; error: PostgrestError | null }> {
    this.logger.info(
      `update user with id ${id} and updateUserDto ${logSafe(updateUserDto)}`,
    );
    return await this.supabase.client
      .from('user_profiles')
      .update(updateUserDto)
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();
  }

  async remove(
    id: User['id'],
    companyId: Company['id'],
  ): Promise<{ data: User | null; error: PostgrestError | null }> {
    this.logger.info(`remove user with id ${id} and companyId ${companyId}`);
    return await this.supabase.client
      .from('user_profiles')
      .delete()
      .eq('id', id)
      .eq('company_id', companyId)
      .select()
      .single();
  }

  async removeAuthUser(id: User['id'], companyId: Company['id']) {
    this.logger.info(
      `remove auth user with id ${id} and companyId ${companyId}`,
    );
    // TODO: check because it's not working.
    return await this.supabase.client.auth.admin.deleteUser(id);
  }

  async updatePassword(userId: string, newPassword: string) {
    this.logger.info(`updatePassword for user ${userId}`);
    return await this.supabase.client.auth.admin.updateUserById(userId, {
      password: newPassword,
    });
  }
}
