import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('utilisateurs')
export class Utilisateur {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column({ type: 'varchar', length: 100 })
    nom!: string;

    @Column({ type: 'varchar', length: 100 })
    prenom!: string;

    @Column({ type: 'varchar', length: 150, unique: true })
    email!: string;

    @Column({ type: 'varchar', length: 20, unique: true, nullable: true })
    telephone!: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    mot_de_passe_hash!: string; // Utile si pas géré par Firebase

    @Column({ type: 'enum', enum: ['citoyen', 'police', 'admin'], default: 'citoyen' })
    role!: string;

    @Column({ type: 'boolean', default: false })
    compte_verifie!: boolean;

    @CreateDateColumn()
    date_creation!: Date;

    @UpdateDateColumn()
    date_mise_a_jour!: Date;
}
