package ir.delosha.patisserie.data.remote

import ir.delosha.patisserie.data.model.*
import retrofit2.http.*

interface DeloshaApiService {
    @GET("api/categories")
    suspend fun getCategories(): List<CategoryDto>

    @GET("api/products")
    suspend fun getProducts(
        @Query("category") category: String? = null,
        @Query("search") search: String? = null,
        @Query("sort") sort: String? = null
    ): List<ProductDto>

    @POST("api/auth/login")
    suspend fun loginCustomer(@Body body: Map<String, String>): AuthResponseDto

    @POST("api/auth/register")
    suspend fun registerCustomer(@Body body: Map<String, String>): AuthResponseDto

    @POST("api/auth/admin/login")
    suspend fun loginAdmin(@Body body: Map<String, String>): AuthResponseDto

    @POST("api/orders")
    suspend fun createOrder(
        @Header("Authorization") bearer: String,
        @Body request: CreateOrderRequestDto
    ): OrderDto

    @GET("api/orders")
    suspend fun getCustomerOrders(@Header("Authorization") bearer: String): List<OrderDto>

    @POST("api/orders/{id}/payment/initiate")
    suspend fun initiatePayment(
        @Header("Authorization") bearer: String,
        @Path("id") orderId: String
    ): PaymentInitResponseDto

    @POST("api/payments/verify")
    suspend fun verifyPayment(
        @Header("Authorization") bearer: String,
        @Body body: Map<String, String>
    ): Map<String, Any>

    @GET("api/admin/dashboard")
    suspend fun getAdminDashboard(@Header("Authorization") bearer: String): AdminDashboardDto

    @GET("api/admin/orders")
    suspend fun getAdminOrders(@Header("Authorization") bearer: String): List<OrderDto>

    @POST("api/admin/orders/{id}/approve")
    suspend fun approveOrder(
        @Header("Authorization") bearer: String,
        @Path("id") orderId: String
    ): OrderDto

    @POST("api/admin/orders/{id}/reject")
    suspend fun rejectOrder(
        @Header("Authorization") bearer: String,
        @Path("id") orderId: String,
        @Body body: Map<String, String>
    ): OrderDto
}
