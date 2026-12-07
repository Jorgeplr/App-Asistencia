require "test_helper"

class FaceServiceClientTest < ActiveSupport::TestCase
  setup { @client = FaceServiceClient.new }

  test "posts multipart image with the internal key and parses the result" do
    stub = stub_face_ok(spoof_score: 0.08)
    result = @client.analyze(StringIO.new(jpeg_bytes))

    assert_requested stub
    assert_requested(:post, FACE_URL) do |req|
      req.headers["X-Internal-Key"] == "test-internal-key" &&
        req.headers["Content-Type"].start_with?("multipart/form-data") &&
        req.body.include?('name="image"')
    end
    assert_equal 128, result.embedding.size
    assert_in_delta 0.08, result.spoof_score, 1e-9
    assert result.quality_ok?
  end

  test "422 raises FaceError with the service code" do
    stub_face_error("multiple_faces")
    error = assert_raises(FaceServiceClient::FaceError) { @client.analyze(StringIO.new(jpeg_bytes)) }
    assert_equal "multiple_faces", error.code
  end

  test "413 raises FaceError image_too_large" do
    stub_request(:post, FACE_URL).to_return(status: 413, body: "")
    error = assert_raises(FaceServiceClient::FaceError) { @client.analyze(StringIO.new(jpeg_bytes)) }
    assert_equal "image_too_large", error.code
  end

  test "timeouts, refused connections and 5xx raise Unavailable" do
    stub_request(:post, FACE_URL).to_timeout
    assert_raises(FaceServiceClient::Unavailable) { @client.analyze(StringIO.new(jpeg_bytes)) }

    stub_request(:post, FACE_URL).to_raise(Errno::ECONNREFUSED)
    assert_raises(FaceServiceClient::Unavailable) { @client.analyze(StringIO.new(jpeg_bytes)) }

    stub_request(:post, FACE_URL).to_return(status: 503, body: "")
    assert_raises(FaceServiceClient::Unavailable) { @client.analyze(StringIO.new(jpeg_bytes)) }
  end

  test "401 is treated as unavailable (misconfigured key)" do
    stub_request(:post, FACE_URL).to_return(status: 401, body: { error: "unauthorized" }.to_json)
    assert_raises(FaceServiceClient::Unavailable) { @client.analyze(StringIO.new(jpeg_bytes)) }
  end
end
