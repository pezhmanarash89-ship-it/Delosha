package ir.delosha.patisserie.data.model

data class CategoryDto(
    val id: String,
    val slug: String,
    val nameFa: String,
    val sortOrder: Int,
    val isActive: Boolean
)

data class ProductImageDto(
    val id: String,
    val imageUrl: String,
    val sortOrder: Int
)

data class ProductOptionDto(
    val id: String,
    val optionType: String,
    val labelFa: String,
    val priceDeltaToman: Long,
    val isAvailable: Boolean
)

data class ProductDto(
    val id: String,
    val categoryId: String,
    val categoryNameFa: String?,
    val nameFa: String,
    val descriptionFa: String,
    val basePriceToman: Long,
    val discountPriceToman: Long?,
    val ingredientsFa: String,
    val allergensFa: String,
    val prepTimeHours: Int,
    val dailyCapacity: Int,
    val stockCount: Int,
    val isAvailable: Boolean,
    val isFeatured: Boolean,
    val isBestseller: Boolean,
    val isNew: Boolean,
    val isSpecialOffer: Boolean,
    val images: List<ProductImageDto>,
    val options: List<ProductOptionDto>
)

data class UserDto(
    val id: String,
    val fullName: String,
    val mobile: String,
    val role: String,
    val city: String
)

data class AuthResponseDto(
    val token: String,
    val user: UserDto
)

data class OrderItemRequestDto(
    val productId: String,
    val quantity: Int,
    val weightOptionId: String?,
    val flavorOptionId: String?,
    val selectedWeightFa: String,
    val selectedFlavorFa: String
)

data class CreateOrderRequestDto(
    val idempotencyKey: String,
    val customerName: String,
    val customerMobile: String,
    val fulfillmentType: String,
    val deliveryAddress: String,
    val requestedDate: String,
    val requestedTimeRange: String,
    val instructions: String,
    val items: List<OrderItemRequestDto>
)

data class OrderDto(
    val id: String,
    val orderCode: String,
    val customerName: String,
    val customerMobile: String,
    val fulfillmentType: String,
    val deliveryAddress: String,
    val requestedDate: String,
    val requestedTimeRange: String,
    val totalToman: Long,
    val status: String,
    val rejectionReason: String
)

data class PaymentInitResponseDto(
    val authority: String,
    val orderId: String,
    val orderCode: String,
    val amountToman: Long,
    val isSimulated: Boolean
)

data class AdminDashboardDto(
    val awaitingApprovalCount: Int,
    val awaitingPaymentCount: Int,
    val inPreparationCount: Int,
    val completedCount: Int,
    val dailySalesToman: Long,
    val totalRevenueToman: Long
)
