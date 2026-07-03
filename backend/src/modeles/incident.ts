import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Utilisateur } from './utilisateur';

@Entity('incidents')
export class Incident {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'enum', enum: ['cambriolage', 'agression', 'accident', 'incendie', 'autre'] })
    type!: string;

    @Column({ type: 'text', nullable: true })
    description!: string;

    @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326 })
    localisation!: any; // Format geoJSON pour PostGIS

    @Column({ type: 'boolean', default: true })
    est_anonyme!: boolean;

    @Column({ type: 'enum', enum: ['en_attente', 'en_cours', 'resolu', 'faux_signalement'], default: 'en_attente' })
    statut!: string;

    @ManyToOne(() => Utilisateur, { nullable: true })
    @JoinColumn({ name: 'signaleur_id' })
    signaleur!: Utilisateur;

    @CreateDateColumn()
    date_signalement!: Date;
}
