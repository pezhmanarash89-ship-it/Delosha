package ir.delosha.patisserie.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import ir.delosha.patisserie.data.model.*
import ir.delosha.patisserie.data.repository.DeloshaRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class DeloshaUiState(
    val categories: List<CategoryDto> = emptyList(),
    val products: List<ProductDto> = emptyList(),
    val selectedCategoryId: String = "all",
    val searchQuery: String = "",
    val cartQuantities: Map<String, Int> = emptyMap(),
    val customerToken: String? = null,
    val adminToken: String? = null,
    val currentUser: UserDto? = null,
    val orders: List<OrderDto> = emptyList(),
    val adminDashboard: AdminDashboardDto? = null,
    val adminOrders: List<OrderDto> = emptyList(),
    val errorMessage: String? = null,
    val isLoading: Boolean = false
)

class DeloshaViewModel(
    private val repository: DeloshaRepository = DeloshaRepository()
) : ViewModel() {

    private val _uiState = MutableStateFlow(DeloshaUiState())
    val uiState: StateFlow<DeloshaUiState> = _uiState.asStateFlow()

    init {
        loadCatalog()
    }

    fun loadCatalog() {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, errorMessage = null)
            try {
                val cats = repository.fetchCategories()
                val prods = repository.fetchProducts()
                _uiState.value = _uiState.value.copy(
                    categories = cats,
                    products = prods,
                    isLoading = false
                )
            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    errorMessage = "عدم دسترسی به سرور دلوشا. اتصال اینترنت را بررسی کنید."
                )
            }
        }
    }

    fun addToCart(productId: String) {
        val current = _uiState.value.cartQuantities.toMutableMap()
        current[productId] = (current[productId] ?: 0) + 1
        _uiState.value = _uiState.value.copy(cartQuantities = current)
    }

    fun removeFromCart(productId: String) {
        val current = _uiState.value.cartQuantities.toMutableMap()
        val qty = current[productId] ?: 0
        if (qty <= 1) current.remove(productId) else current[productId] = qty - 1
        _uiState.value = _uiState.value.copy(cartQuantities = current)
    }

    fun selectCategory(categoryId: String) {
        _uiState.value = _uiState.value.copy(selectedCategoryId = categoryId)
    }

    fun updateSearch(query: String) {
        _uiState.value = _uiState.value.copy(searchQuery = query)
    }
}
