import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('messages_chat')
export class MessageChat {
    @PrimaryGeneratedColumn('uuid')
    id!: string;

    @Column()
    expediteur_id!: string; // 'police' ou l'ID du citoyen (uuid)

    @Column()
    destinataire_id!: string; // 'police' ou l'ID du citoyen (uuid)

    @Column({ type: 'text' })
    contenu_chiffre!: string; // Le message chiffré par le protocole Signal (le serveur ne peut pas le lire)

    @Column({ type: 'enum', enum: ['envoye', 'livre', 'lu'], default: 'envoye' })
    statut!: string;

    @CreateDateColumn()
    timestamp!: Date;
}
