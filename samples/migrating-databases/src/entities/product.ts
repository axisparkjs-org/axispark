import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'migrating_product' })
export class Product {
    @PrimaryGeneratedColumn()
    id: number;

    @Column()
    name: string;

    @Column('integer')
    stock: number;
}
