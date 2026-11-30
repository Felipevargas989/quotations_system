import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt } from 'class-validator';

/** El anticipo de una persona: sus jornadas elegidas (doc 10 §18). */
export class AnticipoDto {
  @IsInt()
  person_id: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(62)
  @IsInt({ each: true })
  staff_ids: number[];
}
