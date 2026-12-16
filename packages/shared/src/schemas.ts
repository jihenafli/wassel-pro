import { z } from 'zod'
import { SHIPMENT_STATUSES } from './status'

const millimes = z.number().int('Montant en millimes entiers').min(0, 'Montant négatif interdit').max(100_000_000)
const optionalText = (max: number) => z.string().trim().max(max).optional().or(z.literal('').transform(() => undefined))

export const PASSWORD_MIN_LENGTH = 10

export const RegisterSchema = z.object({
  companyName: z.string().trim().min(2, 'Nom de société trop court').max(120),
  firstName: z.string().trim().min(1, 'Prénom requis').max(80),
  lastName: z.string().trim().min(1, 'Nom requis').max(80),
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide').max(180),
  phone: optionalText(30),
  password: z.string().min(PASSWORD_MIN_LENGTH, `Au moins ${PASSWORD_MIN_LENGTH} caractères`).max(128),
})
export type RegisterInput = z.infer<typeof RegisterSchema>

const phone = z.string().trim().min(8, 'Téléphone invalide').max(30)
const email = z.string().trim().toLowerCase().email('Adresse e-mail invalide').max(180)
const password = z.string().min(PASSWORD_MIN_LENGTH, `Au moins ${PASSWORD_MIN_LENGTH} caractères`).max(128)
const companyCode = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Code de société invalide').max(60)

export const ACCOUNT_TYPES = ['ADMIN', 'DRIVER', 'SHOP'] as const
export type AccountType = (typeof ACCOUNT_TYPES)[number]

/** Administration : crée une nouvelle société et son compte administrateur. */
export const RegisterCompanySchema = RegisterSchema.extend({ accountType: z.literal('ADMIN') })
/** Livreur : rejoint une société existante grâce à son code ; la société valide ensuite le compte. */
export const RegisterDriverSchema = z.object({
  accountType: z.literal('DRIVER'), companyCode,
  firstName: z.string().trim().min(1, 'Prénom requis').max(80), lastName: z.string().trim().min(1, 'Nom requis').max(80),
  phone, email, password,
})
/** Boutique : rejoint une société existante grâce à son code ; la société valide ensuite le compte. */
export const RegisterShopSchema = z.object({
  accountType: z.literal('SHOP'), companyCode,
  shopName: z.string().trim().min(2, 'Nom de la boutique requis').max(120),
  contactName: optionalText(120), phone, email, password, city: optionalText(80),
})
export const RegisterRequestSchema = z.discriminatedUnion('accountType', [RegisterCompanySchema, RegisterDriverSchema, RegisterShopSchema])
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide'),
  password: z.string().min(1, 'Mot de passe requis').max(128),
})
export type LoginInput = z.infer<typeof LoginSchema>

export const ForgotPasswordSchema = z.object({ email: z.string().trim().toLowerCase().email() })
export const ResetPasswordSchema = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(PASSWORD_MIN_LENGTH).max(128),
})
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(PASSWORD_MIN_LENGTH).max(128),
})

export const FeePayerSchema = z.enum(['SENDER', 'RECIPIENT'])
export const ShipmentStatusSchema = z.enum(SHIPMENT_STATUSES)

export const CreateShipmentSchema = z.object({
  clientId: z.string().uuid().optional(),
  recipientName: z.string().trim().min(2, 'Nom du destinataire requis').max(120),
  recipientPhone: z.string().trim().min(8, 'Téléphone invalide').max(30),
  recipientPhone2: optionalText(30),
  governorate: z.string().trim().min(2, 'Gouvernorat requis').max(60),
  delegation: optionalText(80),
  address: z.string().trim().min(5, 'Adresse requise').max(300),
  description: optionalText(300),
  weightKg: z.number().min(0).max(1000).optional(),
  declaredValue: millimes.optional(),
  codAmount: millimes.default(0),
  deliveryFee: millimes.optional(),
  feePayer: FeePayerSchema.default('RECIPIENT'),
  instructions: optionalText(300),
  scheduledFor: z.string().date().optional(),
})
export type CreateShipmentInput = z.infer<typeof CreateShipmentSchema>

export const UpdateShipmentSchema = CreateShipmentSchema.partial()

export const LocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(100000).optional(),
  speed: z.number().min(0).max(200).optional(),
})
export type LocationInput = z.infer<typeof LocationSchema>

export const ChangeStatusSchema = z.object({
  location: LocationSchema.pick({ lat: true, lng: true }).optional(),
  newStatus: ShipmentStatusSchema,
  reason: optionalText(60),
  comment: optionalText(300),
  idempotencyKey: z.string().min(8).max(100).optional(),
})
export type ChangeStatusInput = z.infer<typeof ChangeStatusSchema>

export const AssignDriverSchema = z.object({ driverId: z.string().uuid() })

export const CreateClientSchema = z.object({
  name: z.string().trim().min(2, 'Nom requis').max(120),
  tradeName: optionalText(120),
  email: z.string().trim().email().optional().or(z.literal('').transform(() => undefined)),
  phone: optionalText(30),
  address: optionalText(200),
  city: optionalText(80),
  governorate: optionalText(60),
  taxIdentifier: optionalText(40),
  /** Si fourni avec un e-mail, un accès boutique (rôle CLIENT) est créé. */
  password: z.string().min(PASSWORD_MIN_LENGTH).max(128).optional().or(z.literal('').transform(() => undefined)),
})

export const CreateDriverSchema = z.object({
  firstName: z.string().trim().min(1, 'Prénom requis').max(80),
  lastName: z.string().trim().min(1, 'Nom requis').max(80),
  phone: z.string().trim().min(8, 'Téléphone invalide').max(30),
  email: z.string().trim().toLowerCase().email().optional().or(z.literal('').transform(() => undefined)),
  licenseNo: optionalText(40),
  /** Si fourni avec un e-mail, un compte de connexion (rôle DRIVER) est créé. */
  password: z.string().min(PASSWORD_MIN_LENGTH).max(128).optional().or(z.literal('').transform(() => undefined)),
})

export const CashCollectionSchema = z.object({
  driverId: z.string().uuid(),
  transactionIds: z.array(z.string().uuid()).min(1, 'Sélectionnez au moins un encaissement').max(500),
  receivedAmount: millimes,
  note: optionalText(300),
})

export const SettlementSchema = z.object({
  clientId: z.string().uuid(),
  transactionIds: z.array(z.string().uuid()).min(1).max(500),
})

export const SettlementPaymentSchema = z.object({
  amount: millimes.refine((v) => v > 0, 'Montant requis'),
  mode: z.enum(['CASH', 'TRANSFER']),
  reference: optionalText(80),
})

export const ReverseEntrySchema = z.object({ reason: z.string().trim().min(3, 'Motif requis').max(300) })

export const ParseAddressSchema = z.object({ address: z.string().trim().min(5).max(500) })

export const CreateUserSchema = z.object({
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide'),
  password: z.string().min(PASSWORD_MIN_LENGTH, `Au moins ${PASSWORD_MIN_LENGTH} caractères`).max(128),
  firstName: z.string().trim().min(1, 'Prénom requis').max(80),
  lastName: z.string().trim().min(1, 'Nom requis').max(80),
  phone: optionalText(30),
  role: z.enum(['COMPANY_ADMIN', 'DISPATCHER', 'FINANCE']),
})

export const UpdateBrandingSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  tradeName: optionalText(120),
  email: z.string().trim().email().optional().or(z.literal('').transform(() => undefined)),
  phone: optionalText(30),
  address: optionalText(200),
  city: optionalText(80),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Couleur au format #RRGGBB').optional(),
  secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Couleur au format #RRGGBB').optional(),
})

export const PlanAddSchema = z.object({
  shipmentIds: z.array(z.string().uuid()).min(1).max(100),
  date: z.string().date(),
  driverId: z.string().uuid().optional(), // réservé au personnel de gestion ; un livreur planifie toujours pour lui-même
})

export const UpdateSettingsSchema = z.object({ idleAlertHour: z.number().int().min(0).max(23) })
export const AlertAckSchema = z.object({ key: z.string().min(3).max(200) })
