import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('tokens_fcm')
export class TokenFCM {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', unique: true })
    token!: string;

    // Localisation pour le push zonal
    @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326 })
    localisation!: any;

    @Column({ type: 'varchar', nullable: true })
    appareil_id!: string;

    @CreateDateColumn()
    date_creation!: Date;

    @UpdateDateColumn()
    derniere_activite!: Date;
}
