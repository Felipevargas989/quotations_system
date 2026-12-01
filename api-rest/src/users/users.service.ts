import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  forwardRef,
} from '@nestjs/common';
import { PinoLogger } from 'nestjs-pino';
import { assertCupo, derechosDe, type EmpresaConPlan } from 'src/auth/derechos';
import { PermisosService } from 'src/auth/permisos.service';
import { olvidarPerfil } from 'src/cache/memoria';
import { Company } from 'src/companies/entities/company.entity';
import { SuperAdminService } from 'src/super-admin/super-admin.service';
import { logSafe } from '../logging/log-safe';
import { CreateUserDto } from './dto/create-user.dto';
import { SignupDto } from './dto/signup.dto';
import { UpdateAparienciaDto } from './dto/update-apariencia.dto';
import { UpdatePasswordDto } from './dto/update-password.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { User, UserRole } from './entities/user.entity';
import { CreateUser } from './types';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly logger: PinoLogger,
    @Inject(forwardRef(() => SuperAdminService))
    private readonly superAdminService: SuperAdminService,
    private readonly permisosService: PermisosService,
  ) {
    this.logger.setContext(UsersService.name);
  }

  async create(
    createUserDto: CreateUserDto,
    companyId: Company['id'],
    cupo?: { usuarios_max?: number | null; plan?: string | null },
  ): Promise<any> {
    // El tope de usuarios del plan (paso 3.2, 14-09-2026). Se cuenta
    // ANTES de crear nada en auth: si no, quedaría una cuenta huérfana
    // en Supabase sin perfil. Bajar de plan no bloquea a nadie que ya
    // exista — solo impide agregar uno más (decisión de Felipe).
    if (cupo && cupo.usuarios_max !== null && cupo.usuarios_max !== undefined) {
      const usados = await this.usersRepository.contarDeEmpresa(companyId);
      assertCupo('usuarios_max', usados, cupo.usuarios_max, cupo.plan);
    }
    try {
      // 1. Create user in auth.users table
      const { data, error } =
        await this.usersRepository.createAuthUser(createUserDto);
      const userAuth = data.user;

      if (error) throw error;
      if (!userAuth?.id) throw new Error('User ID is required');

      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { password, ...rest } = createUserDto;
      const newUser: CreateUser = {
        ...rest,
        user_id: userAuth?.id,
        company_id: companyId,
      };

      // 2. Create user in public.user_profiles table
      return this.usersRepository.createUser(newUser);
    } catch (error) {
      this.logger.error(error);
      // `new Error(objeto)` fabricaba "[object Object]" — el mismo bicho
      // que mordió al embudo el 14-09. Los errores de Supabase son
      // OBJETOS PLANOS con `message`, no instancias de Error: se mira
      // eso antes de rendirse (16-09-2026, segunda pasada: la primera
      // solo cubría instancias de Error y el bicho entró igual).
      const m = (error as { message?: unknown } | null)?.message;
      throw new Error(
        error instanceof Error
          ? error.message
          : typeof m === 'string' && m
            ? m
            : String(error),
      );
    }
  }

  findAll(companyId: Company['id'] | undefined, userRole?: UserRole) {
    this.logger.info(`findAll users with companyId ${companyId}`);
    return this.usersRepository.findAll(companyId, userRole);
  }

  findOne(id: User['id']) {
    this.logger.info(`findOne user with id ${id}`);
    return this.usersRepository.findOne(id);
  }

  /** Ver un perfil solo si es de la empresa de la sesión (14-09-2026). */
  async findOneDeLaEmpresa(id: User['id'], companyId: Company['id']) {
    const { data, error } = await this.usersRepository.findOne(id);
    if (error || !data || data.company_id !== companyId) {
      throw new NotFoundException('Usuario no encontrado');
    }
    // El perfil es por donde la app se entera de sus derechos (paso 3.2,
    // 14-09-2026). La cuenta la hace el motor y viaja hecha: la app no
    // tiene ninguna copia de la tabla de planes, así que cambiar lo que
    // trae un plan no obliga a publicar la web de nuevo.
    const empresa = data.companies as EmpresaConPlan | null;
    const derechos = derechosDe(empresa);
    // Y de sus permisos por cargo (doc 22 §5, 05-11-2026), con la misma
    // cuenta que usa el motor: el menú, las rutas y los botones dejan de
    // tener su propia copia.
    // Sin lo reservado al súper administrador si no es esta persona (doc
    // 22 §10); `dueno_user_id` le dice a la app quién lo es, para la
    // etiqueta de Equipo.
    const [permisos, dueno_user_id] = await Promise.all([
      this.permisosService.delUsuario(companyId, data.role, data.user_id),
      this.permisosService.duenoDe(companyId),
    ]);
    // Y los tipos de cliente que trabaja (doc 22 §9): null si todos. Si no
    // se pueden leer, el perfil sale igual y la app usa lo de fábrica.
    const tipos_de_cliente = await this.permisosService
      .nombresDeSusTipos(companyId, data.role)
      .catch(() => undefined);
    return {
      data: {
        ...data,
        permisos,
        dueno_user_id,
        ...(tipos_de_cliente !== undefined ? { tipos_de_cliente } : {}),
        companies: empresa ? { ...empresa, ...derechos } : empresa,
      },
      error: null,
    };
  }

  /** Editar un perfil solo si es de la empresa de la sesión (14-09-2026). */
  async update(
    id: User['id'],
    updateUserDto: UpdateUserDto,
    companyId: Company['id'],
  ) {
    this.logger.info(
      `update user with id ${id} and updateUserDto ${logSafe(updateUserDto)}`,
    );
    const { data, error } = await this.usersRepository.update(
      id,
      updateUserDto,
      companyId,
    );
    if (error || !data) {
      throw new NotFoundException('Usuario no encontrado');
    }
    // El guardián recuerda perfiles 1 hora por el id de Auth (user_id),
    // no por el id del perfil que llega en la ruta. Sin esto, un cambio
    // de cargo no regía hasta una hora después: Cotota (03-11-2026) pasó
    // de vendedor a operaciones y el motor le siguió negando los
    // respaldos.
    olvidarPerfil(data.user_id);
    return { data, error: null };
  }

  /**
   * El personaje y el color de cada uno (migración 167, 27-10-2026): el
   * Seguimiento los muestra junto a cada nota, así que los ve cualquier
   * cargo, siempre solo los de su empresa.
   */
  apariencias(companyId: Company['id']) {
    return this.usersRepository.aparienciasDeEmpresa(companyId);
  }

  /**
   * Cada uno cambia SOLO lo suyo: la persona y la empresa salen de la
   * sesión, nunca del body. Lo que no viene se deja como está; null lo
   * quita.
   */
  async updateApariencia(
    userId: User['user_id'],
    companyId: Company['id'],
    dto: UpdateAparienciaDto,
  ) {
    const cambios: Pick<User, 'personaje' | 'color'> = {};
    if (dto.personaje !== undefined) cambios.personaje = dto.personaje;
    if (dto.color !== undefined) cambios.color = dto.color;
    if (Object.keys(cambios).length === 0) {
      throw new BadRequestException('No hay nada que cambiar');
    }
    const { data, error } = await this.usersRepository.updateApariencia(
      userId,
      companyId,
      cambios,
    );
    if (error) throw error;
    if (!data) throw new NotFoundException('Usuario no encontrado');
    return data;
  }

  async remove(id: User['id'], companyId: Company['id']) {
    this.logger.info(`remove user with id ${id} and companyId ${companyId}`);

    // 1. remove user from public.user_profiles table
    const { data, error } = await this.usersRepository.remove(id, companyId);

    if (error) {
      this.logger.error(error);
      throw error;
    }

    // El guardián recuerda perfiles 1 hora: al eliminar, se olvida YA. La
    // memoria va por el id de Auth (user_id); antes se olvidaba el id del
    // perfil y el eliminado seguía entrando hasta una hora (03-11-2026).
    if (data) olvidarPerfil(data.user_id);

    // 2. remove user from auth.users table
    const { error: authError } = await this.usersRepository.removeAuthUser(
      id,
      companyId,
    );

    if (authError) {
      this.logger.error(authError);
      throw authError;
    }

    return { message: 'User removed successfully' };
  }

  async updatePassword(userId: string, updatePasswordDto: UpdatePasswordDto) {
    this.logger.info(`updatePassword for user ${userId}`);

    try {
      const { data, error } = await this.usersRepository.updatePassword(
        userId,
        updatePasswordDto.newPassword,
      );

      if (error) {
        throw new Error(`Failed to update password: ${error.message}`);
      }

      return {
        message: 'Password updated successfully',
        data: data,
      };
    } catch (error) {
      this.logger.error('Error in updatePassword service:', error);
      throw error;
    }
  }

  async signup(signupDto: SignupDto) {
    this.logger.info(`signup with signupDto ${logSafe(signupDto)}`);

    return this.superAdminService.createSuscription(signupDto);
  }
}
