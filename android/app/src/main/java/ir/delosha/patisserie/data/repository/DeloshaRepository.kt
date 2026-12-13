package ir.delosha.patisserie.data.repository

import ir.delosha.patisserie.BuildConfig
import ir.delosha.patisserie.data.model.*
import ir.delosha.patisserie.data.remote.DeloshaApiService
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

class DeloshaRepository {
    private val api: DeloshaApiService by lazy {
        val client = OkHttpClient.Builder().build()
        Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(DeloshaApiService::class.java)
    }

    suspend fun fetchCategories(): List<CategoryDto> = api.getCategories()

    suspend fun fetchProducts(category: String? = null, search: String? = null): List<ProductDto> =
        api.getProducts(category = category, search = search)

    suspend fun loginCustomer(mobile: String, password: String): AuthResponseDto =
        api.loginCustomer(mapOf("mobile" to mobile, "password" to password))

    suspend fun loginAdmin(passcode: String): AuthResponseDto =
        api.loginAdmin(mapOf("passcode" to passcode))

    suspend fun submitOrder(token: String, req: CreateOrderRequestDto): OrderDto =
        api.createOrder("Bearer $token", req)

    suspend fun fetchCustomerOrders(token: String): List<OrderDto> =
        api.getCustomerOrders("Bearer $token")

    suspend fun approveOrder(token: String, orderId: String): OrderDto =
        api.approveOrder("Bearer $token", orderId)

    suspend fun rejectOrder(token: String, orderId: String, reason: String): OrderDto =
        api.rejectOrder("Bearer $token", orderId, mapOf("reason" to reason))

    suspend fun fetchAdminDashboard(token: String): AdminDashboardDto =
        api.getAdminDashboard("Bearer $token")

    suspend fun fetchAdminOrders(token: String): List<OrderDto> =
        api.getAdminOrders("Bearer $token")
}
